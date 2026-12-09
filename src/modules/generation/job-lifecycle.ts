import {prisma} from "@/lib/prisma";
import {withOwnedBookLock} from "@/modules/book/book-lock";
import type {Prisma} from "@prisma/client";
export const liveJobStates=["queued","running","cancel-requested"];
export async function ownsGeneration(tx:Prisma.TransactionClient,bookId:string,jobId?:string){
 const book=await tx.book.findUniqueOrThrow({where:{id:bookId}});
 if(!["pending","generating"].includes(book.status))return false;
 if(!jobId)return !(await tx.generationJob.count({where:{bookId,status:{in:liveJobStates}}}));
 return Boolean(await tx.generationJob.findFirst({where:{id:jobId,bookId,status:{in:["queued","running"]}},select:{id:true}}));
}
export async function cancelBookGeneration(bookId:string,userId:string,jobId?:string){
 return withOwnedBookLock(bookId,userId,async tx=>{
  const b=await tx.book.findUniqueOrThrow({where:{id:bookId}});
  if(!["pending","generating","cancel-requested"].includes(b.status))return false;
  const latest=await tx.generationJob.findFirst({where:{bookId,status:{in:liveJobStates}},orderBy:{createdAt:"desc"}});
  if(jobId&&latest?.id!==jobId)return false;
  const generatedCount=await tx.bookPuzzle.count({where:{bookId}});
  // All accepted writes use the same lock and verify job identity. Once this
  // transaction commits no canceled job can commit another puzzle.
  await tx.generationJob.updateMany({where:{bookId,status:{in:liveJobStates}},data:{status:"canceled",generatedCount,validCount:generatedCount,completedAt:new Date(),error:null}});
  await tx.book.update({where:{id:bookId},data:{status:"canceled"}});
  return true;
 });
}
export async function finalizeJobFailure(bookId:string,userId:string,jobId?:string){
 await withOwnedBookLock(bookId,userId,async tx=>{
  if(!await ownsGeneration(tx,bookId,jobId))return;
  const count=await tx.bookPuzzle.count({where:{bookId}});
  if(jobId)await tx.generationJob.updateMany({where:{id:jobId,bookId,status:{in:liveJobStates}},data:{status:count?"partial":"failed",generatedCount:count,validCount:count,error:"Generation did not finish; retry missing puzzles",completedAt:new Date()}});
  await tx.book.update({where:{id:bookId},data:{status:"failed"}});
 });
}
