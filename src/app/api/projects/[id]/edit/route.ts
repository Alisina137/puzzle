import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {layoutSchema} from "@/lib/project-contract";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {ProjectConflict,ProjectMissing,ProjectRevisionConflict} from "@/modules/book/project.service";
import {editProject} from "@/modules/book/project-edit.service";
import {z} from "zod";
export async function PATCH(req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const p=z.object({revision:z.string().datetime(),title:z.string().trim().min(1).max(120).optional(),layout:layoutSchema.optional(),order:z.array(z.string().min(1)).min(1).max(500).optional(),add:z.number().int().min(1).max(300).optional(),remove:z.array(z.string().min(1)).min(1).max(300).optional()}).strict().refine(v=>Number(Boolean(v.add))+Number(Boolean(v.remove))+Number(Boolean(v.order))<=1).safeParse(await readBoundedJson(req));if(!p.success)return Response.json({error:"Invalid editor change"},{status:400});const id=(await params).id;const result=await editProject(s.user.id,id,p.data);
 if(p.data.remove){const {QualityReportService}=await import("@/modules/quality/quality-report.service");await QualityReportService.generateReport(id).catch(()=>null);}
 return Response.json(result);
 }catch(e){return Response.json({error:e instanceof ProjectConflict||e instanceof ProjectMissing?e.message:"Editor change failed; retry",...(e instanceof ProjectRevisionConflict?{code:"REVISION_CONFLICT"}:{})},{status:e instanceof ProjectConflict?409:e instanceof ProjectMissing?404:e instanceof BodyLimitError?413:503});}
}
