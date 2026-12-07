import { NextRequest } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { apiResponse } from "@/lib/api-response";
export async function POST(_req:NextRequest,{ params: routeParams }:{params:Promise<{bookId:string}>}){
  const params = await routeParams;
  const params = await routeParams;
  const session=await getServerSession(authOptions);
  if(!session?.user?.id)return apiResponse.unauthorized("Please sign in");
  try{
    const book=await prisma.book.findFirst({where:{id:params.bookId,userId:session.user.id},select:{id:true}});
    if(!book)return apiResponse.notFound("Book not found");
    const {enqueueBookGeneration}=await import("@/modules/generation/enqueue");
    const result=await enqueueBookGeneration(book.id,session.user.id,true);
    return apiResponse.success(result,result.alreadyComplete?"Book already generated":"Generation queued");
  }catch{return Response.json({success:false,error:"Unable to queue generation. Check Redis and retry."},{status:503});}
}
