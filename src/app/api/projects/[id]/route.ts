import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {mutateProject,ProjectConflict,ProjectMissing} from "@/modules/book/project.service";
import {layoutSchema} from "@/lib/project-contract";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {z} from "zod";
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const b=await prisma.book.findFirst({where:{id:(await params).id,userId:s.user.id},include:{_count:{select:{bookPuzzles:true}},generationJobs:{orderBy:{createdAt:"desc"},take:1,select:{id:true,status:true}}}});return b?Response.json(b):Response.json({error:"Project unavailable"},{status:404});}catch{return Response.json({error:"Could not load project"},{status:503});}
}
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const p=z.object({action:z.enum(["save","archive","restore","duplicate","delete"]),revision:z.string().datetime(),title:z.string().trim().min(1).max(255).optional(),layout:layoutSchema.optional(),confirmation:z.string().max(255).optional(),key:z.string().min(16).max(100).optional()}).strict().safeParse(await readBoundedJson(req));if(!p.success)return Response.json({error:"Invalid project change"},{status:400});return Response.json(await mutateProject(s.user.id,(await params).id,p.data));}catch(e){return Response.json({error:e instanceof ProjectConflict||e instanceof ProjectMissing?e.message:"Could not change project; retry."},{status:e instanceof ProjectConflict?409:e instanceof ProjectMissing?404:e instanceof BodyLimitError?413:503});}
}
