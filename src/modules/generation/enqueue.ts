import { generationQueue } from "@/lib/queue";
import { withOwnedBookLock } from '@/modules/book/book-lock';
import { liveJobStates } from "./job-lifecycle";
import { randomUUID,createHash } from "node:crypto";
async function enqueue(bookId:string,userId:string,repair=false,expectedJobId?:string){
 const selected=await withOwnedBookLock(bookId,userId,async tx=>{
   const b=await tx.book.findUniqueOrThrow({where:{id:bookId},include:{_count:{select:{bookPuzzles:true}}}});
   if(b.status==="archived"||b.status==="exporting")throw new Error("Project unavailable for generation");
   if(["ready","exported"].includes(b.status)&&(!repair||b._count.bookPuzzles>=b.puzzleCount))return null;
   const existing=await tx.generationJob.findFirst({where:{bookId,status:{in:liveJobStates}},orderBy:{createdAt:"desc"}});
   if(existing){if(expectedJobId&&existing.id!==expectedJobId)return existing;return existing;}
   if(expectedJobId){
     const old=await tx.generationJob.findFirst({where:{id:expectedJobId,bookId,status:{in:["failed","partial","canceled","blocked"]}}});
     if(!old)throw new Error("Job cannot be retried");
     const retry=await tx.generationJob.findUnique({where:{id:"retry-"+createHash("sha256").update(old.id).digest("hex").slice(0,48)}});
     if(retry)return retry;
   }
   const j=await tx.generationJob.create({data:{id:expectedJobId?"retry-"+createHash("sha256").update(expectedJobId).digest("hex").slice(0,48):randomUUID(),bookId,status:"queued",requestedCount:b.puzzleCount,generatedCount:b._count.bookPuzzles,validCount:b._count.bookPuzzles,log:{kind:"generation"}}});
   await tx.book.update({where:{id:bookId},data:{status:"pending"}});
   return j;
 });
 if(!selected)return {jobId:null,alreadyComplete:true};
 if(!liveJobStates.includes(selected.status))return {jobId:selected.id,alreadyComplete:selected.status==="completed"};
 const queueId="generate-"+bookId+"-"+selected.id;
 try{
   const existing=await generationQueue.getJob(queueId);
   if(existing){
    const state=await existing.getState();
    if(state==="failed"||state==="completed"){try{await existing.retry(state);}catch(error){if(await existing.getState()===state)throw error;}}
   }else await generationQueue.add("puzzle-generation",{bookId,userId,generationId:selected.id},{jobId:queueId,attempts:3,backoff:{type:"exponential",delay:5000}});
 }catch(error){
   await withOwnedBookLock(bookId,userId,async tx=>{
    const changed=await tx.generationJob.updateMany({where:{id:selected.id,status:"queued"},data:{status:"blocked",error:"Queue unavailable; retry this job",completedAt:new Date()}});
    if(changed.count)await tx.book.updateMany({where:{id:bookId,status:"pending"},data:{status:"failed"}});
   }).catch(()=>null);
   throw error;
 }
 return {jobId:selected.id,alreadyComplete:false};
}
export async function enqueueBookGeneration(bookId:string,userId:string,repair=false,expectedJobId?:string){
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{return await Promise.race([enqueue(bookId,userId,repair,expectedJobId),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new Error("Queue unavailable; retry the same book")),15000);})]);}
 finally{if(timer)clearTimeout(timer);}
}
