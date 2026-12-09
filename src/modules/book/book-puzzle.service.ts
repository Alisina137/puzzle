import { withOwnedBookLock } from "./book-lock";
import { prisma } from "@/lib/prisma";

export interface PuzzleOperationResult {
  success: boolean;
  message: string;
  bookId: string;
  puzzleId?: string;
  bookPuzzle?: unknown;
}

export class BookPuzzleService {
  /**
   * Delete a puzzle from a book
   */
  static async deletePuzzle(
    bookId: string,
    puzzleId: string,
    userId: string
  ): Promise<PuzzleOperationResult> {
    try {
      await withOwnedBookLock(bookId,userId,async tx=>{
        const book=await tx.book.findUniqueOrThrow({where:{id:bookId}});
        if(["pending","generating","cancel-requested","exporting","archived"].includes(book.status))throw new Error("Wait for generation before deleting a puzzle");
        const link=await tx.bookPuzzle.findFirst({where:{bookId,OR:[{puzzleId},{id:puzzleId}]}});
        if(!link)throw new Error("Puzzle not found in this book");
        await tx.bookPuzzle.delete({where:{id:link.id}});
        const remaining=await tx.bookPuzzle.findMany({where:{bookId},orderBy:{position:"asc"}});
        const offset=Math.max(0,...remaining.flatMap(link=>[link.position,link.displayNumber]))+remaining.length+1;
        for(let i=0;i<remaining.length;i++)await tx.bookPuzzle.update({where:{id:remaining[i].id},data:{position:offset+i,displayNumber:offset+i+1}});
        for(let i=0;i<remaining.length;i++)await tx.bookPuzzle.update({where:{id:remaining[i].id},data:{position:i,displayNumber:i+1}});
        await tx.book.update({where:{id:bookId},data:{puzzleCount:Math.max(0,book.puzzleCount-1),status:remaining.length===book.puzzleCount-1&&remaining.length>0?book.status:"failed"}});
      });
      // Refresh the report after the committed edit; failure must not misreport a successful deletion.
      const {QualityReportService}=await import("@/modules/quality/quality-report.service");
      await QualityReportService.generateReport(bookId).catch(()=>null);
      return {
        success: true,
        message: "Puzzle deleted successfully",
        bookId,
        puzzleId,
      };
    } catch (error) {
      console.error("[BookPuzzleService] Error deleting puzzle:", error);
      return {
        success: false,
        message: "Unable to delete puzzle; verify ownership and generation status",
        bookId,
        puzzleId,
      };
    }
  }

  /**
   * Delete multiple puzzles from a book
   */
  static async deletePuzzles(
    bookId: string,
    puzzleIds: string[],
    userId: string
  ): Promise<PuzzleOperationResult> {
    try {
      let deletedCount = 0;

      for (const puzzleId of puzzleIds) {
        const result = await this.deletePuzzle(bookId, puzzleId, userId);
        if (result.success) {
          deletedCount++;
        }
      }

      return {
        success: true,
        message: `${deletedCount} puzzles deleted successfully`,
        bookId,
      };
    } catch (error) {
      console.error("[BookPuzzleService] Error deleting puzzles:", error);
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to delete puzzles",
        bookId,
      };
    }
  }

  /**
   * Get a puzzle with its book context
   */
  static async getPuzzleWithBook(
    puzzleId: string,
    userId?: string
  ): Promise<any | null> {
    try {
      const bookPuzzle = await prisma.bookPuzzle.findFirst({
        where: {
          puzzleId,
          book: userId ? { userId } : {},
        },
        include: {
          book: true,
          puzzle: {
            include: {
              versions: true,
            },
          },
          solution: true,
        },
      });

      return bookPuzzle;
    } catch (error) {
      console.error("[BookPuzzleService] Error fetching puzzle with book:", error);
      return null;
    }
  }

  /**
   * Regenerate a puzzle in a book
   */
  static async regeneratePuzzle(
    bookId: string,
    puzzleId: string,
    userId: string
  ): Promise<PuzzleOperationResult> {
    try {
      const {GenerationService}=await import("@/modules/generation/generation.service");
      const bookPuzzle=await GenerationService.regeneratePuzzle(bookId,puzzleId,userId);
      return {
        success: true,
        message: "Puzzle regenerated successfully",
        bookId,
        puzzleId,
        bookPuzzle,
      };
    } catch (error) {
      console.error("[BookPuzzleService] Error regenerating puzzle:", error);
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to regenerate puzzle",
        bookId,
        puzzleId,
      };
    }
  }

  /**
   * Regenerate multiple puzzles in a book
   */
  static async regeneratePuzzles(
    bookId: string,
    puzzleIds: string[],
    userId: string
  ): Promise<PuzzleOperationResult> {
    try {
      let queuedCount = 0;

      for (const puzzleId of puzzleIds) {
        const result = await this.regeneratePuzzle(bookId, puzzleId, userId);
        if (result.success) {
          queuedCount++;
        }
      }

      return {
        success: true,
        message: `${queuedCount} puzzles queued for regeneration`,
        bookId,
      };
    } catch (error) {
      console.error("[BookPuzzleService] Error regenerating puzzles:", error);
      return {
        success: false,
        message: error instanceof Error ? error.message : "Failed to regenerate puzzles",
        bookId,
      };
    }
  }
}