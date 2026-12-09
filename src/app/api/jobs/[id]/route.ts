import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {cancelBookGeneration} from "@/modules/generation/job-lifecycle";
import {z} from "zod";
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const page=Math.max(1,Math.min(10000,Math.floor(Number(new URL(req.url).searchParams.get("page"))||1)));const job=await prisma.generationJob.findFirst({where:{id:(await params).id,book:{userId:s.user.id}},include:{book:{select:{id:true,title:true,status:true}},_count:{select:{attempts:true}},attempts:{orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*20,take:20}}});return job?Response.json(job):Response.json({error:"Job unavailable"},{status:404});}catch{return Response.json({error:"Could not load job"},{status:503});}
}
export async function POST(req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const p=z.object({action:z.enum(["cancel","retry"])}).strict().safeParse(await readBoundedJson(req));if(!p.success)return Response.json({error:"Invalid job action"},{status:400});const job=await prisma.generationJob.findFirst({where:{id:(await params).id,book:{userId:s.user.id}},select:{id:true,bookId:true,status:true}});if(!job)return Response.json({error:"Job unavailable"},{status:404});
 if(p.data.action==="cancel"){return await cancelBookGeneration(job.bookId,s.user.id,job.id)?Response.json({status:"canceled"}):Response.json({error:"Job already finished or changed"},{status:409});}
 if(!["canceled","failed","partial","blocked"].includes(job.status))return Response.json({error:"Only incomplete terminal jobs can be retried"},{status:409});
 const {enqueueBookGeneration}=await import("@/modules/generation/enqueue");return Response.json(await enqueueBookGeneration(job.bookId,s.user.id,true,job.id));}catch(e){return Response.json({error:"Job action unavailable. Check services and retry."},{status:e instanceof BodyLimitError?413:503});}
}
