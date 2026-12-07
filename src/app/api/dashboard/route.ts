import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export async function GET() {
  try {
    const session=await getServerSession(authOptions);
    if(!session?.user?.id)return NextResponse.json({error:"Unauthorized"},{status:401});
    const userId=session.user.id;
    const [books,activeJobs,recent]=await Promise.all([
      prisma.book.findMany({where:{userId},select:{status:true,puzzleCount:true,_count:{select:{bookPuzzles:true}}}}),
      prisma.generationJob.count({where:{book:{userId},status:{in:["pending","generating","running","queued","active"]}}}),
      prisma.book.findMany({where:{userId},orderBy:[{updatedAt:"desc"},{id:"desc"}],take:6,select:{id:true,title:true,theme:true,status:true,puzzleCount:true,updatedAt:true,_count:{select:{bookPuzzles:true}}}}),
    ]);
    return NextResponse.json({activeProjects:books.filter(b=>b.status!=="archived").length,needsReview:books.filter(b=>b.status!=="archived"&&(b.status==="failed"||(b.status==="ready"&&b._count.bookPuzzles!==b.puzzleCount))).length,activeJobs,recent},{headers:{"Cache-Control":"private, no-store"}});
  } catch {
    return NextResponse.json({error:"Unable to load workspace summary"},{status:503});
  }
}
