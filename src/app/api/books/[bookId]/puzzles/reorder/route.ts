import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { BookReorderService } from "@/modules/book";
import { z } from "zod";

const reorderSchema = z.object({
  revision:z.string().datetime().optional(),
  puzzleOrder: z.array(z.string().min(1)).min(1).max(500).optional(),
  order: z.array(z.string().min(1)).min(1).max(500).optional(),
}).refine(data => Boolean(data.puzzleOrder) !== Boolean(data.order), 'Provide exactly one puzzle order');

export async function PUT(
  request: NextRequest,
  { params: routeParams }: { params: Promise<{ bookId: string }> }
) {
  const params = await routeParams;
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const body = await readBoundedJson(request);
    
    const validationResult = reorderSchema.safeParse(body);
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

    const result = await BookReorderService.reorderPuzzles(
      params.bookId,
      (validationResult.data.puzzleOrder ?? validationResult.data.order)!,
      session.user.id,validationResult.data.revision
    );

    if (!result.success) {
      return NextResponse.json(
        {
          success: false,
          error: result.message,
        },
        { status: result.message.includes("Project changed")?409:result.message === "Unauthorized" ? 401 : 400 }
      );
    }

    return NextResponse.json({
      success: true,
      data: result,
      message: result.message,
    });
  } catch (error) {
    if(error instanceof BodyLimitError)return NextResponse.json({success:false,error:error.message},{status:413});
    console.error("[API] Error reordering puzzles:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to reorder puzzles",
      },
      { status: 500 }
    );
  }
}

export const PATCH = PUT;
