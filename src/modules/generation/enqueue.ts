import { generationQueue } from "@/lib/queue";
import { prisma } from "@/lib/prisma";
export async function enqueueBookGeneration(bookId:string,userId:string){
  const book=await prisma.book.findFirst({where:{id:bookId,userId},select:{status:true}});
  if(!book)throw new Error("Book not found or unauthorized");
  if(["ready","exported","exporting"].includes(book.status))return {jobId:null,alreadyComplete:true};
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
