import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {listVersions,changeVersion} from "@/modules/book/project-versions";
import {ProjectConflict,ProjectMissing} from "@/modules/book/project.service";
import {z} from "zod";
type Context={params:Promise<{id:string;linkId:string}>};
export async function GET(_req:Request,{params}:Context){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const p=await params;return Response.json(await listVersions(s.user.id,p.id,p.linkId));}catch(e){return Response.json({error:"Version history unavailable"},{status:e instanceof ProjectMissing?404:503});}
}
export async function POST(req:Request,{params}:Context){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const v=z.object({action:z.enum(["prepare","accept","discard","restore"]),id:z.string().optional(),revision:z.string().datetime()}).strict().safeParse(await readBoundedJson(req));if(!v.success)return Response.json({error:"Invalid version request"},{status:400});const p=await params;
 if(v.data.action==="prepare"){const {GenerationService}=await import("@/modules/generation/generation.service");return Response.json(await GenerationService.prepareReplacement(p.id,p.linkId,s.user.id,v.data.revision));}
 if(!v.data.id)return Response.json({error:"Version ID required"},{status:400});await changeVersion(s.user.id,p.id,p.linkId,{action:v.data.action,id:v.data.id,revision:v.data.revision});return Response.json({success:true});}catch(e){return Response.json({error:e instanceof ProjectConflict?e.message:"Version action failed; existing puzzle preserved."},{status:e instanceof BodyLimitError?413:e instanceof ProjectMissing?404:409});}
}
