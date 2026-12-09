import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {z} from "zod";
export async function GET(){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const user=await prisma.user.findUnique({where:{id:s.user.id},select:{name:true,email:true}});return user?Response.json(user):Response.json({error:"Account unavailable"},{status:404});}
 catch{return Response.json({error:"Profile unavailable; retry"},{status:503});}
}
export async function PATCH(req:Request){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const parsed=z.object({name:z.string().trim().max(100)}).strict().safeParse(await readBoundedJson(req));
 if(!parsed.success)return Response.json({error:"Name must be at most 100 characters"},{status:400});
 const user=await prisma.user.update({where:{id:s.user.id},data:{name:parsed.data.name||null},select:{name:true,email:true}});
 return Response.json(user);}
 catch(error){return Response.json({error:error instanceof BodyLimitError?"Request body exceeds limit":"Profile could not be saved; retry"},{status:error instanceof BodyLimitError?413:503});}
}
