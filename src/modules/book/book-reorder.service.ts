import {withOwnedBookLock} from "./book-lock";
import {exactPermutation} from "@/lib/book-integrity";
import { prisma } from "@/lib/prisma";

export interface ReorderResult {
  success: boolean;
  message: string;
  bookId: string;
  reorderedPuzzles: number;
}

export class BookReorderService {
  /**
   * Reorder puzzles in a book
   * @param bookId - The ID of the book
   * @param puzzleOrder - Array of puzzle IDs in the new order
   * @param userId - The ID of the user (for authorization)
   */
  static async reorderPuzzles(
    bookId: string,
    puzzleOrder: string[],
    userId: string,
    revision?:string
  ): Promise<ReorderResult> {
    try {
      await withOwnedBookLock(bookId,userId,async tx=>{
        const book=await tx.book.findUniqueOrThrow({where:{id:bookId}});
        if(revision&&book.updatedAt.toISOString()!==revision)throw new Error("Project changed; refresh before retrying");
        if(["pending","generating","cancel-requested","exporting","archived"].includes(book.status))throw new Error("Wait for generation before reordering");
        const links=await tx.bookPuzzle.findMany({where:{bookId},orderBy:{position:"asc"}});
        const ids=links.map(link=>link.id), puzzleIds=links.map(link=>link.puzzleId);
        const order=exactPermutation(ids,puzzleOrder)?puzzleOrder:exactPermutation(puzzleIds,puzzleOrder)?puzzleOrder.map(id=>links.find(link=>link.puzzleId===id)!.id):null;
        if(!order)throw new Error("Reorder must contain every puzzle exactly once");
        const offset=Math.max(0,...links.flatMap(link=>[link.position,link.displayNumber]))+links.length+1;
        for(let i=0;i<order.length;i++)await tx.bookPuzzle.update({where:{id:order[i]},data:{position:offset+i,displayNumber:offset+i+1}});
        for(let i=0;i<order.length;i++)await tx.bookPuzzle.update({where:{id:order[i]},data:{position:i,displayNumber:i+1}});
        await tx.book.update({where:{id:bookId},data:{updatedAt:new Date()}});
      });
      return {
        success: true,
        message: "Puzzles reordered successfully",
        bookId,
        reorderedPuzzles: puzzleOrder.length,
      };
    } catch (error) {
      console.error("[BookReorderService] Error reordering puzzles:", error);
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to reorder puzzles",
        bookId,
        reorderedPuzzles: 0,
      };
    }
  }

  /**
   * Get the current puzzle order for a book
   */
  static async getPuzzleOrder(bookId: string): Promise<string[]> {
    try {
      const bookPuzzles = await prisma.bookPuzzle.findMany({
        where: { bookId },
        orderBy: { position: "asc" },
        select: { puzzleId: true },
      });

      return bookPuzzles.map((bp) => bp.puzzleId);
    } catch (error) {
      console.error("[BookReorderService] Error getting puzzle order:", error);
      return [];
    }
  }

  /**
   * Move a puzzle to a new position
   */
  static async movePuzzleToPosition(
    bookId: string,
    puzzleId: string,
    newPosition: number,
    userId: string
  ): Promise<ReorderResult> {
    try {
      // Verify book ownership
      const book = await prisma.book.findUnique({
        where: { id: bookId },
      });

      if (!book) {
        return {
          success: false,
          message: "Book not found",
          bookId,
          reorderedPuzzles: 0,
        };
      }

      if (book.userId !== userId) {
        return {
          success: false,
          message: "Unauthorized",
          bookId,
          reorderedPuzzles: 0,
        };
      }

      // Get all book puzzles
      const bookPuzzles = await prisma.bookPuzzle.findMany({
        where: { bookId },
        orderBy: { position: "asc" },
        select: {
          puzzleId: true,
        },
      });

      const puzzleIds = bookPuzzles.map((bp) => bp.puzzleId);
      const currentIndex = puzzleIds.indexOf(puzzleId);

      if (currentIndex === -1) {
        return {
          success: false,
          message: "Puzzle not found in this book",
          bookId,
          reorderedPuzzles: 0,
        };
      }

      // Remove puzzle from current position and insert at new position
      puzzleIds.splice(currentIndex, 1);
      puzzleIds.splice(newPosition, 0, puzzleId);

      // Update positions
      const result = await this.reorderPuzzles(bookId, puzzleIds, userId);
      if (!result.success) return result;

      return {
        success: true,
        message: "Puzzle moved successfully",
        bookId,
        reorderedPuzzles: 1,
      };
    } catch (error) {
      console.error("[BookReorderService] Error moving puzzle:", error);
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to move puzzle",
        bookId,
        reorderedPuzzles: 0,
      };
    }
  }
}