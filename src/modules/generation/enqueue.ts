import { generationQueue } from "@/lib/queue";
import { prisma } from "@/lib/prisma";
import { withOwnedBookLock } from '@/modules/book/book-lock';
async function enqueue(bookId:string,userId:string,repair=false){
  const book=await prisma.book.findFirst({where:{id:bookId,userId},select:{status:true}});
  if(!book)throw new Error("Book not found or unauthorized");
  if(['ready','exported','exporting'].includes(book.status)){
    if(!repair||book.status==='exporting')return {jobId:null,alreadyComplete:true};
    const changed=await withOwnedBookLock(bookId,userId,async tx=>{
      const current=await tx.book.findUniqueOrThrow({where:{id:bookId},include:{_count:{select:{bookPuzzles:true}}}});
      if(current._count.bookPuzzles>=current.puzzleCount)return false;
      if(['ready','exported'].includes(current.status))await tx.book.update({where:{id:bookId},data:{status:'pending'}});
      return true;
    });
    if(!changed)return {jobId:null,alreadyComplete:true};
  }
  const jobId="generate-"+bookId;
  const existing=await generationQueue.getJob(jobId);
  if(existing){
    const state=await existing.getState();
    if(state==="failed"||state==="completed"){
      try{await existing.retry(state);}catch(error){if(await existing.getState()===state)throw error;}
    }
  }else await generationQueue.add("puzzle-generation",{bookId,userId},{jobId,attempts:3,backoff:{type:"exponential",delay:5000}});
  return {jobId,alreadyComplete:false};
}

export async function enqueueBookGeneration(bookId:string,userId:string,repair=false){
  let timer: ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([enqueue(bookId,userId,repair),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error('Queue unavailable; retry the same book')),15000);})]);}
  finally{if(timer)clearTimeout(timer);}
}
