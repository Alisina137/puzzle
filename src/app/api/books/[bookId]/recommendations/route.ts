import { prisma } from "@/lib/prisma";
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { RecommendationService } from "@/modules/quality";

export async function GET(
  request: NextRequest,
  { params: routeParams }: { params: Promise<{ bookId: string }> }
) {
  const params = await routeParams;
  const params = await routeParams;
  try {
    const session = await getServerSession(authOptions);
    
    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }
    const owned = await prisma.book.findFirst({where:{id:params.bookId,userId:session.user.id},select:{id:true}});
    if (!owned) return NextResponse.json({success:false,error:"Book not found"},{status:404});

    const result = await RecommendationService.getRecommendations(params.bookId);
    
    if (!result) {
      return NextResponse.json(
        { success: false, error: "Failed to generate recommendations" },
        { status: 500 }
      );
    }
    
    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error("[API] Error fetching recommendations:", error);
    return NextResponse.json(
      {
        success: false,
        error: "Failed to fetch recommendations",
      },
      { status: 500 }
    );
  }
}
