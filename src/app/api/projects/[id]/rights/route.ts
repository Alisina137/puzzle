import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {prisma} from "@/lib/prisma";
import {withOwnedBookLock} from "@/modules/book/book-lock";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {rightsSchema,rightsApproved} from "@/lib/engines/resource-contract";
import {mergeStudio,studioMetadata,editableStatus} from "@/lib/project-contract";
import type {Prisma} from "@prisma/client";
import {z} from "zod";
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const id=(await params).id,p=z.object({revision:z.string().datetime(),rights:rightsSchema}).strict().safeParse(await readBoundedJson(req));if(!p.success||!rightsApproved(p.data.rights))return Response.json({error:"Supply a reviewed source and commercial rights attestation"},{status:400});
 if(!await prisma.book.findFirst({where:{id,userId:s.user.id},select:{id:true}}))return Response.json({error:"Project unavailable"},{status:404});
 return await withOwnedBookLock(id,s.user.id,async tx=>{const b=await tx.book.findUniqueOrThrow({where:{id}});const meta=studioMetadata(b.generationSettings);if(!meta.engine||b.updatedAt.toISOString()!==p.data.revision||!editableStatus(b.status))return Response.json({error:"Project changed or cannot be reviewed now"},{status:409});
 const updated=await tx.book.update({where:{id},data:{generationSettings:mergeStudio(b.generationSettings,{rightsApproved:true,rightsReview:{...p.data.rights,date:new Date().toISOString(),scope:"frozen project resource snapshot"}}) as Prisma.InputJsonValue}});return Response.json({id,updatedAt:updated.updatedAt});});
 }catch(e){return Response.json({error:"Rights review could not be saved"},{status:e instanceof BodyLimitError?413:503});}
}
