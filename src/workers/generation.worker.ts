import "dotenv/config";
import { Worker, Job } from "bullmq";
import { redisConnection } from "@/lib/redis.js";
import { QUEUE_NAMES } from "@/lib/queue-names.js";
import { GenerationService } from "@/modules/generation/generation.service.js";
import { prisma } from "@/lib/prisma.js";

interface GenerationJobData { bookId:string;userId:string }
export const generationWorker=new Worker<GenerationJobData>(QUEUE_NAMES.GENERATION,async(job:Job<GenerationJobData>)=>{
  const {bookId,userId}=job.data;
  if(!bookId||!userId)throw new Error("Invalid generation job");
  try {
    const result=await GenerationService.generateBook(bookId,userId);
    if(result.failedPuzzles>0)throw new Error("Book is incomplete or has invalid solutions");
    await job.updateProgress(100);
    return result;
  }catch(error){
    if(job.attemptsMade+1 >= (job.opts.attempts??1)){
      await prisma.book.updateMany({where:{id:bookId,userId,status:{in:["pending","generating"]}},data:{status:"failed"}}).catch(()=>{console.error("[Worker] Could not persist failure status");});
    }
    throw error;
  }
},{connection:redisConnection,concurrency:1});

generationWorker.on("ready",()=>console.log("[Worker] Redis connected; ready for jobs"));
generationWorker.on("error",error=>console.error("[Worker] Connection/worker error:",error.name));
generationWorker.on("failed",(job,error)=>console.error("[Worker] Job failed:",job?.id,error.name));
generationWorker.on("completed",job=>console.log("[Worker] Job completed:",job.id));
let closing=false;
async function stop(){if(closing)return;closing=true;try{await generationWorker.close();}finally{redisConnection.disconnect();await prisma.$disconnect();}}
process.on("SIGINT",()=>void stop());
process.on("SIGTERM",()=>void stop());
