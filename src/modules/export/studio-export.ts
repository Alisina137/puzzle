import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {withOwnedBookLock} from "@/modules/book/book-lock";
import {studioMetadata,mergeStudio,editableStatus} from "@/lib/project-contract";
import {classic,planSchema,type DocumentPlan,type LayoutPlan} from "@/lib/composer-contract";
import {readSource} from "@/modules/pdf/composer-source";
import {compose,digest,renderPlan} from "@/modules/pdf/composer";
export class StudioExportError extends Error{constructor(message:string,public status=409){super(message)}}
const json=(x:unknown)=>JSON.parse(JSON.stringify(x)) as Prisma.InputJsonValue;
type FileInfo={kind:"interior"|"answers";name:string;bytes:number};
type Snapshot={studio:1;keyDigest:string;preflight:string;plan:DocumentPlan;files:FileInfo[];error?:string;lease?:string;started?:number};
export function snapshotOf(value:unknown):Snapshot|null{const s=value as Snapshot|null;return s?.studio===1&&s.plan&&Array.isArray(s.files)?s:null;}
export async function currentPlan(owner:string,id:string,override?:LayoutPlan){
 const b=await prisma.book.findFirst({where:{id,userId:owner},select:{generationSettings:true}});
 if(!b)throw new StudioExportError("Project unavailable",404);
 const source=await readSource(id,owner);if(!source)throw new StudioExportError("Project unavailable",404);
 const saved=planSchema.safeParse(studioMetadata(b.generationSettings).composer);
 const plan=compose(source,override??(saved.success?saved.data:classic));return {plan,token:digest(plan)};
}
export async function savePlan(owner:string,id:string,revision:string,layout:LayoutPlan){
 if(!await prisma.book.findFirst({where:{id,userId:owner}}))throw new StudioExportError("Project unavailable",404);
 return withOwnedBookLock(id,owner,async tx=>{const b=await tx.book.findUniqueOrThrow({where:{id}});if(b.updatedAt.toISOString()!==revision||!editableStatus(b.status))throw new StudioExportError("Project changed or is locked. Reload before saving.");
 const updated=await tx.book.update({where:{id},data:{generationSettings:json(mergeStudio(b.generationSettings,{composer:layout})),updatedAt:new Date(Math.max(Date.now(),b.updatedAt.getTime()+1))}});return {revision:updated.updatedAt.toISOString()};});
}
export async function createStudioExport(owner:string,bookId:string,revision:string,token:string,acknowledged:boolean,key:string){
 const id="studio-"+digest([owner,key]).slice(0,48),keyDigest=digest([bookId,revision,token,acknowledged]);
 const prior=await prisma.export.findFirst({where:{id,userId:owner}});if(prior){if(snapshotOf(prior.options)?.keyDigest!==keyDigest)throw new StudioExportError("Export key already used for different options");return prior.id;}
 if(!await prisma.book.findFirst({where:{id:bookId,userId:owner}}))throw new StudioExportError("Project unavailable",404);
 await withOwnedBookLock(bookId,owner,async tx=>{const exists=await tx.export.findUnique({where:{id}});if(exists){if(exists.userId!==owner||snapshotOf(exists.options)?.keyDigest!==keyDigest)throw new StudioExportError("Export key conflict");return;}
 const b=await tx.book.findUniqueOrThrow({where:{id:bookId}});const source=await readSource(bookId,owner,tx);if(!source||source.revision!==revision)throw new StudioExportError("Stale preflight: run checks again");
 const stored=planSchema.safeParse(studioMetadata(b.generationSettings).composer);
 const plan=compose(source,stored.success?stored.data:classic);
 if(digest(plan)!==token)throw new StudioExportError("Stale preflight: run checks again");
 if(plan.errors.length||plan.warnings.length&&!acknowledged)throw new StudioExportError("Resolve blockers and acknowledge warnings before export");
 const options:Snapshot={studio:1,keyDigest,preflight:token,plan,files:[]};
 await tx.export.create({data:{id,bookId,userId:owner,format:"studio-pdf",status:"pending",preflightPassed:true,preflightErrors:[],preflightWarnings:json(plan.warnings),options:json(options)}});});
 return id;
}
async function record(owner:string,id:string){const row=await prisma.export.findFirst({where:{id,userId:owner,book:{userId:owner}}});if(!row)throw new StudioExportError("Export unavailable",404);return row;}
function filePath(id:string,name:string){if(!/^studio-[a-f0-9]{48}$/.test(id)||!/^([a-f0-9-]{36})-(interior|answers)\.pdf$/.test(name))throw new StudioExportError("Invalid file reference");return path.resolve(process.env.STORAGE_PATH||"./storage","studio-exports",id,name);}
export async function runStudioExport(owner:string,id:string,retry=false){
 const row=await record(owner,id),snapshot=snapshotOf(row.options);if(!snapshot)throw new StudioExportError("Legacy export has no retained snapshot; create a fresh export.");
 if(row.status==="completed"&&!retry)return row;
 if(row.status==="processing"&&Date.now()-(snapshot.started??0)<300000)throw new StudioExportError("Export is already rendering");
 if(row.status==="completed"&&retry){const available=await Promise.all(snapshot.files.map(f=>fileAvailable(id,f)));if(available.every(Boolean))return row;}
 if(row.status!=="pending"&&!retry)return row;
 const lease=randomUUID(),claimed={...snapshot,lease,started:Date.now(),error:undefined};
 const claim=await prisma.export.updateMany({where:{id,userId:owner,status:row.status,options:{equals:json(snapshot)}},data:{status:"processing",options:json(claimed)}});
 if(!claim.count)throw new StudioExportError("Export changed; refresh");
 const files:FileInfo[]=[];
 try{const kinds:FileInfo["kind"][]=snapshot.plan.answerPages.length?["interior","answers"]:["interior"];
 for(const kind of kinds){const buffer=await renderPlan(snapshot.plan,kind==="answers");const name=lease+"-"+kind+".pdf",target=filePath(id,name);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target+".tmp",buffer,{flag:"wx"});await fs.rename(target+".tmp",target);files.push({kind,name,bytes:buffer.length});}
 const done=await prisma.export.updateMany({where:{id,userId:owner,status:"processing",options:{equals:json(claimed)}},data:{status:"completed",filesize:files.reduce((n,f)=>n+f.bytes,0),completedAt:new Date(),url:"/api/exports/"+id+"/download",options:json({...snapshot,files})}});
 if(!done.count)throw Error("Export claim lost");return await record(owner,id);
 }catch{await prisma.export.updateMany({where:{id,userId:owner,status:"processing",options:{equals:json(claimed)}},data:{status:"failed",options:json({...snapshot,error:"Rendering or local storage failed. Retry the retained snapshot."})}}).catch(()=>{});return await record(owner,id);}
}
async function fileAvailable(id:string,f:FileInfo){try{const info=await fs.lstat(filePath(id,f.name));return info.isFile()&&!info.isSymbolicLink()&&info.size===f.bytes;}catch{return false;}}
export async function studioDetails(owner:string,id:string){const row=await record(owner,id),s=snapshotOf(row.options);if(!s)return {id:row.id,bookId:row.bookId,status:row.status,format:row.format,createdAt:row.createdAt,files:[],legacy:true};const files=await Promise.all(s.files.map(async f=>({kind:f.kind,bytes:f.bytes,available:await fileAvailable(id,f)})));return {id:row.id,bookId:row.bookId,status:row.status==="completed"&&files.some(f=>!f.available)?"expired":row.status,format:row.format,title:s.plan.title,revision:s.plan.revision,layout:s.plan.layout,pageCount:s.plan.pages.length,answerPageCount:s.plan.answerPages.length,width:s.plan.width,height:s.plan.height,createdAt:row.createdAt,completedAt:row.completedAt,files,errors:s.plan.errors,warnings:s.plan.warnings,error:s.error,legacy:false};}
export async function downloadStudio(owner:string,id:string,kind:string){const row=await record(owner,id),s=snapshotOf(row.options);if(!s||row.status!=="completed")throw new StudioExportError("Export not ready");const f=s.files.find(f=>f.kind===kind);if(!f||!await fileAvailable(id,f))throw new StudioExportError("File missing; retry this snapshot",404);const buffer=await fs.readFile(filePath(id,f.name));if(buffer.subarray(0,5).toString()!=="%PDF-"||!buffer.subarray(-1024).includes(Buffer.from("%%EOF")))throw new StudioExportError("File integrity check failed; retry snapshot");return {buffer,title:s.plan.title+(kind==="answers"?" answers":"")};}
