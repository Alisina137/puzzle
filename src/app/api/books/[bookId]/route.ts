import { retryDatabaseRead, safeErrorCode } from "@/lib/read-retry";
﻿import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> },
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { bookId } = await context.params;

    if (!bookId) {
      return Response.json(
        { error: "Book ID is required" },
        { status: 400 },
      );
    }

    const book = await retryDatabaseRead(()=>prisma.book.findUnique({
      where: {
        id: bookId, userId:session.user.id,
      },
      select: {
        id: true,
        userId: true,
        title: true,
        theme: true,
        puzzleCount: true,
        status: true,
        qualityScore: true,
        createdAt: true,
        updatedAt:true,
        generationSettings:true,

        bookPuzzles: {
          select: {
            id: true,
            position: true,
            displayNumber: true,

            puzzle: {
              select: {
                id: true,
                type: true,
                difficulty: true,
                qualityScore: true,
                data: true,
              },
            },

            puzzleVersion: {
              select: {
                id: true,
                versionNumber: true,
                data: true,
              },
            },

            solution: {
              select: {
                id: true,
                data: true,
              },
            },
          },

          orderBy: {
            position: "asc",
          },
        },
      },
    }));

    if (!book) {
      return Response.json(
        { error: "Book not found" },
        { status: 404 },
      );
    }

    if (book.userId !== session.user.id) {
      return Response.json(
        { error: "Forbidden" },
        { status: 403 },
      );
    }

    return Response.json({
      success: true,
      data: book,
    });
  } catch (error: unknown) {
    console.error("Error fetching book:", safeErrorCode(error));

    return Response.json(
      {
        error:"Unable to load book. Check database connection and retry.",code:safeErrorCode(error),
      },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ bookId: string }> },
) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return Response.json(
        { error: "Unauthorized" },
        { status: 401 },
      );
    }

    const { bookId } = await context.params;

    if (!bookId) {
      return Response.json(
        { error: "Book ID is required" },
        { status: 400 },
      );
    }

    const book = await prisma.book.findUnique({
      where: { id: bookId },
      select: {
        id: true,
        userId: true,
      },
    });

    if (!book) {
      return Response.json(
        { error: "Book not found" },
        { status: 404 },
      );
    }

    if (book.userId !== session.user.id) {
      return Response.json(
        { error: "Forbidden" },
        { status: 403 },
      );
    }

    // Legacy delete now archives, so old bookmarks cannot bypass recovery protections.
    const {mutateProject}=await import("@/modules/book/project.service");
    const current=await prisma.book.findUniqueOrThrow({where:{id:bookId}});
    await mutateProject(session.user.id,bookId,{action:"archive",revision:current.updatedAt.toISOString()});

    return Response.json({
      success: true,
      message: "Book archived successfully",
    });
  } catch (error: unknown) {
    console.error("Error deleting book:", error);

    return Response.json(
      {
        error:
          "Failed to delete book; retry.",
      },
      { status: 500 },
    );
  }
}
