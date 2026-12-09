import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { RecommendationService } from "@/modules/quality";
import { z } from "zod";

const applyFixSchema = z.object({
  puzzleId: z.string().optional(),
});

export async function POST(
  request: NextRequest,
  { params: routeParams }: { params: Promise<{ bookId: string; id: string }> },
) {
  const params = await routeParams;
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 },
      );
    }
    const owned = await prisma.book.findFirst({where:{id:params.bookId,userId:session.user.id},select:{id:true,status:true}});
    if (!owned) return NextResponse.json({success:false,error:"Book not found"},{status:404});

    if(["pending","generating","cancel-requested","archived","exporting"].includes(owned.status))return NextResponse.json({error:"Project is read-only during active work or archive"},{status:409});
    const body = await readBoundedJson(request);
    const validationResult = applyFixSchema.safeParse(body);

    if (!validationResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Validation failed",
          details: validationResult.error.issues,
        },
        { status: 400 },
      );
    }

    const result = await RecommendationService.applyFix(
      params.bookId,
      params.id,
      validationResult.data.puzzleId,
    );

    return NextResponse.json({
      success: result.success,
      data: result,
    });
  } catch (error) {
    if(error instanceof BodyLimitError)return NextResponse.json({success:false,error:error.message},{status:413});
    console.error("[API] Error applying fix:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to apply fix",
      },
      { status: 500 },
    );
  }
}
