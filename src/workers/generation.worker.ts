import "dotenv/config";
import { Worker, Job } from "bullmq";
import { redisConnection, producerConnection } from "@/lib/redis.js";
import { QUEUE_NAMES } from "@/lib/queue-names.js";
import { GenerationService } from "@/modules/generation/generation.service.js";
import { workerHeartbeatKey } from "@/lib/studio-status";
import { finalizeJobFailure } from "@/modules/generation/job-lifecycle";
import {runStudioExport} from "@/modules/export/studio-export";
import { prisma } from "@/lib/prisma.js";
import {tickBatches} from "@/modules/production/production.service";
import {tickBundles} from "@/modules/production/bundle.service";

interface GenerationJobData { bookId:string;userId:string;generationId?:string }
export const generationWorker=new Worker<GenerationJobData>(QUEUE_NAMES.GENERATION,async(job:Job<GenerationJobData>)=>{
  const {bookId,userId,generationId}=job.data;
  if(!bookId||!userId)throw new Error("Invalid generation job");
  try {
    const result=await GenerationService.generateBook(bookId,userId,generationId);
    if(generationId){const current=await prisma.generationJob.findUnique({where:{id:generationId},select:{status:true}});if(current&&!["queued","running"].includes(current.status))return result;}
    if(result.failedPuzzles>0)throw new Error("Book is incomplete or has invalid solutions");
    await job.updateProgress(100);
    return result;
  }catch(error){
    if(job.attemptsMade+1 >= (job.opts.attempts??1)){
      await finalizeJobFailure(bookId,userId,generationId).catch(()=>{console.error("[Worker] Could not persist failure status");});
    }
    throw error;
  }
},{connection:redisConnection,concurrency:1});

const studioExportWorker=new Worker<{id:string;owner:string}>(QUEUE_NAMES.EXPORT,async job=>{if(job.name!=="render-studio"||!job.data.id||!job.data.owner)throw new Error("Invalid export job");const row=await runStudioExport(job.data.owner,job.data.id,true);if(row.status!=="completed")throw new Error("Export unavailable");return {id:row.id,status:row.status};},{connection:redisConnection,concurrency:1});
studioExportWorker.on("error",error=>console.warn("[Export worker]",error.name));
let heartbeat:ReturnType<typeof setInterval>|undefined;
let heartbeatBusy=false;
let productionBusy=false;
async function productionTick(){if(closing||productionBusy||redisConnection.status!=="ready")return;productionBusy=true;try{await tickBatches();await tickBundles();}catch(e){console.warn("[Production worker]",e instanceof Error?e.name:"Unavailable");}finally{productionBusy=false;}}
let productionTimer:ReturnType<typeof setInterval>|undefined;
async function beat(){
 if(closing||heartbeatBusy||!generationWorker.isRunning()||redisConnection.status!=="ready")return;
 heartbeatBusy=true;
 try{await producerConnection.set(workerHeartbeatKey(),String(Date.now()),"EX",120);}catch{}finally{heartbeatBusy=false;}
}
generationWorker.on("ready",()=>{console.log("[Worker] Redis connected; ready for jobs");void beat();if(!productionTimer){productionTimer=setInterval(()=>void productionTick(),5000);productionTimer.unref();void productionTick();}if(!heartbeat){heartbeat=setInterval(()=>void beat(),10000);heartbeat.unref();}});
generationWorker.on("error",error=>console.error("[Worker] Connection/worker error:",error.name));
generationWorker.on("failed",(job,error)=>console.error("[Worker] Job failed:",job?.id,error.name));
generationWorker.on("completed",job=>console.log("[Worker] Job completed:",job.id));
let closing=false;
async function stop(){if(closing)return;closing=true;if(heartbeat)clearInterval(heartbeat);if(productionTimer)clearInterval(productionTimer);try{await Promise.all([generationWorker.close(),studioExportWorker.close()]);}finally{producerConnection.disconnect();redisConnection.disconnect();await prisma.$disconnect();}}
process.on("SIGINT",()=>void stop());
process.on("SIGTERM",()=>void stop());
