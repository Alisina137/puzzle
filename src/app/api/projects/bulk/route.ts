import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {ProjectConflict,ProjectMissing} from "@/modules/book/project.service";
import {bulkProjectState} from "@/modules/book/project-edit.service";
import {z} from "zod";
export async function PATCH(req:Request){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const p=z.object({action:z.enum(["archive","restore"]),items:z.array(z.object({id:z.string().min(1),revision:z.string().datetime()}).strict()).min(1).max(20)}).strict().safeParse(await readBoundedJson(req));if(!p.success)return Response.json({error:"Invalid selection"},{status:400});return Response.json(await bulkProjectState(s.user.id,p.data.action,p.data.items));}catch(e){return Response.json({error:e instanceof ProjectConflict||e instanceof ProjectMissing?e.message:"Bulk change failed; no changes committed."},{status:e instanceof ProjectConflict?409:e instanceof ProjectMissing?404:e instanceof BodyLimitError?413:503});}
}
