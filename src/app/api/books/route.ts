import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import type { CreateBookInput } from "@/modules/book/book.service";
import { listOwnedBooks } from "@/modules/book/book-read.service";
import { safeErrorCode } from "@/lib/read-retry";
import { randomUUID } from "node:crypto";
import { z } from "zod";

// Validation schema for book creation
const createBookSchema = z.object({
  title: z.string().min(1).max(255),
  theme: z.string().min(1).max(100),
  puzzleCount: z.number().int().min(1).max(100),
  targetAudience: z.string().min(1),
  difficultyLevel: z.string().min(1),
  generationSettings: z.object({
    gridSize: z.number().int().min(5).max(25),
    wordsPerPuzzle: z.number().int().min(3).max(30),
    minWordLength: z.number().int().min(2).max(15),
    maxWordLength: z.number().int().min(2).max(25),
    directions: z.number().int().min(2).max(8),
    allowReverse: z.boolean(),
    overlap: z.enum(["low","medium","high"]),
    vocabularyLevel: z.enum(["simple","common","intermediate","advanced"]),
  }).passthrough().refine(s=>s.minWordLength<=s.maxWordLength&&s.maxWordLength<=s.gridSize,"Word lengths must fit the grid").optional(),
});

export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = randomUUID();
  const headers = { "Cache-Control": "private, no-store", "X-Request-Id": requestId };
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ success: false, error: "Please sign in again", code: "UNAUTHORIZED", requestId }, { status: 401, headers });
    }
    const books = await listOwnedBooks(session.user.id);
    return NextResponse.json({ success: true, data: books, count: books.length }, { headers });
  } catch (error) {
    const code = safeErrorCode(error);
    console.error("[API] Book list request failed", { requestId, code });
    return NextResponse.json(
      { success: false, error: code === "P1001" ? "Cannot reach Neon PostgreSQL. Check your internet and direct database connection; your saved books have not been deleted." : "Unable to load your books. Please retry.", code, requestId },
      { status: 503, headers: {...headers, "Retry-After":"5"} },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await readBoundedJson(request);
    
    // Validate input
    const validationResult = createBookSchema.safeParse(body);
    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed",
          details: validationResult.error.issues,
        },
        { status: 400 }
      );
    }

    const data = validationResult.data as CreateBookInput;
    if(data.generationSettings)delete data.generationSettings._studio;
    const { BookService } = await import("@/modules/book/book.service");
    const book = await BookService.createBook(session.user.id, data);
    
    return NextResponse.json({
      success: true,
      data: book,
    }, { status: 201 });
  } catch (error) {
    if(error instanceof BodyLimitError)return NextResponse.json({success:false,error:error.message},{status:413});
    console.error("[API] Error creating book:", safeErrorCode(error));
    return NextResponse.json(
      {
        success: false,
        error: "Unable to create book. Check connectivity and review your settings.",
      },
      { status: 500 }
    );
  }
}
