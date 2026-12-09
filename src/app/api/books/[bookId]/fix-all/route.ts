import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { RecommendationService } from "@/modules/quality";

export async function POST(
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
    const owned = await prisma.book.findFirst({where:{id:params.bookId,userId:session.user.id},select:{id:true,status:true}});
    if (!owned) return NextResponse.json({success:false,error:"Book not found"},{status:404});

    if(["pending","generating","cancel-requested","archived","exporting"].includes(owned.status))return NextResponse.json({error:"Project is read-only during active work or archive"},{status:409});
    const result = await RecommendationService.applyAllCriticalFixes(params.bookId);
    
    return NextResponse.json({
      success: result.success,
      data: result,
    });
  } catch (error) {
    console.error("[API] Error applying all fixes:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Failed to apply fixes",
      },
      { status: 500 }
    );
  }
}
