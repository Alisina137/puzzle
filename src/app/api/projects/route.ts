import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {ResourceError} from "@/modules/library/resource.service";
import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {projectInput} from "@/lib/project-contract";
import {createProject,ProjectConflict} from "@/modules/book/project.service";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {z} from "zod";
export async function GET(req:Request){
 const session=await getServerSession(authOptions);if(!session?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const q=new URL(req.url).searchParams;const page=Math.min(10000,Math.max(1,Math.floor(Number(q.get("page"))||1)));const search=(q.get("search")||"").slice(0,255);const archived=q.get("tab")==="archived";const status=q.get("status");const sort=q.get("sort");const type=q.get("type");const where:import("@prisma/client").Prisma.BookWhereInput={userId:session.user.id,status:archived?"archived":status&&["draft","pending","generating","ready","failed","exported","canceled","cancel-requested"].includes(status)?status:{not:"archived"},...(search?{title:{contains:search,mode:"insensitive" as const}}:{}),...(type==="worksheet"?{generationSettings:{path:["_studio","productType"],equals:"worksheet"}}:type==="book"?{OR:[{generationSettings:{path:["_studio","productType"],equals:"book"}},{NOT:{generationSettings:{path:["_studio","productType"],equals:"worksheet"}}},{generationSettings:{equals:Prisma.DbNull}},{generationSettings:{path:["_studio","productType"],equals:Prisma.AnyNull}}]}:{})};
 const [total,items]=await Promise.all([prisma.book.count({where}),prisma.book.findMany({where,skip:(page-1)*20,take:20,orderBy:sort==="title"?[{title:"asc"},{id:"asc"}]:sort==="created"?[{createdAt:"desc"},{id:"desc"}]:[{updatedAt:"desc"},{id:"desc"}],select:{id:true,title:true,theme:true,status:true,puzzleCount:true,qualityScore:true,updatedAt:true,generationSettings:true,_count:{select:{bookPuzzles:true}}}})]);
 return Response.json({items,total,page});}catch{return Response.json({error:"Could not load projects. Retry."},{status:503});}
}
export async function POST(req:Request){
 const session=await getServerSession(authOptions);if(!session?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const p=z.object({key:z.string().min(16).max(100),input:projectInput}).strict().safeParse(await readBoundedJson(req));if(!p.success)return Response.json({error:"Invalid project configuration",details:p.error.issues},{status:400});return Response.json(await createProject(session.user.id,p.data.input,p.data.key),{status:201});}
 catch(e){return Response.json({error:e instanceof ProjectConflict||e instanceof ResourceError?e.message:"Could not save draft. Retry using the same request."},{status:e instanceof ProjectConflict?409:e instanceof ResourceError?e.status:e instanceof BodyLimitError?413:503});}
}
