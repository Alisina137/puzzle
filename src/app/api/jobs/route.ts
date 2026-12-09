import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {liveJobStates} from "@/modules/generation/job-lifecycle";
export async function GET(req:Request){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const q=new URL(req.url).searchParams;const page=Math.max(1,Math.min(10000,Math.floor(Number(q.get("page"))||1)));const search=(q.get("search")||"").slice(0,255);const where={book:{userId:s.user.id,...(search?{title:{contains:search,mode:"insensitive" as const}}:{})},status:q.get("tab")==="history"?{notIn:liveJobStates}:{in:liveJobStates}};
 const [total,items]=await Promise.all([prisma.generationJob.count({where}),prisma.generationJob.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*20,take:20,include:{book:{select:{id:true,title:true,status:true}}}})]);return Response.json({items,total,page});}catch{return Response.json({error:"Jobs unavailable; retry"},{status:503});}
}
