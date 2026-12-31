import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {createHash,randomUUID} from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {withOwnedBookLock} from "@/modules/book/book-lock";
import {studioMetadata,mergeStudio,editableStatus,projectLayout} from "@/lib/project-contract";
import {classic,planSchema,type DocumentPlan,type LayoutPlan} from "@/lib/composer-contract";
import {readSource} from "@/modules/pdf/composer-source";
import {sameInterior} from "./interior-identity";
import {compose,digest,renderPlan} from "@/modules/pdf/composer";
export class StudioExportError extends Error{constructor(message:string,public status=409){super(message)}}
export class StudioRevisionConflict extends StudioExportError{}
const requireHash=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
const json=(x:unknown)=>JSON.parse(JSON.stringify(x)) as Prisma.InputJsonValue;
type FileInfo={kind:"interior"|"answers";name:string;bytes:number;sha256:string};
type Snapshot={studio:1;keyDigest:string;preflight:string;acknowledgedAt?:string;plan:DocumentPlan;files:FileInfo[];error?:string;lease?:string;started?:number};
export function snapshotOf(value:unknown):Snapshot|null{const s=value as Snapshot|null;return s?.studio===1&&s.plan&&Array.isArray(s.files)?s:null;}
function defaultLayout(value:unknown):LayoutPlan{const legacy=projectLayout(value);return {...classic,size:legacy?.pageSize??"A4",answers:legacy?.solutionPlacement??"back"};}
export async function currentPlan(owner:string,id:string,override?:LayoutPlan){
 const b=await prisma.book.findFirst({where:{id,userId:owner},select:{generationSettings:true}});
 if(!b)throw new StudioExportError("Project unavailable",404);
 const source=await readSource(id,owner);if(!source)throw new StudioExportError("Project unavailable",404);
 const saved=planSchema.safeParse(studioMetadata(b.generationSettings).composer);
 const plan=compose(source,override??(saved.success?saved.data:defaultLayout(b.generationSettings)));return {plan,token:digest(plan)};
}
export async function savePlan(owner:string,id:string,revision:string,layout:LayoutPlan){
 if(!await prisma.book.findFirst({where:{id,userId:owner}}))throw new StudioExportError("Project unavailable",404);
 return withOwnedBookLock(id,owner,async tx=>{const b=await tx.book.findUniqueOrThrow({where:{id}});if(b.updatedAt.toISOString()!==revision)throw new StudioRevisionConflict("Project changed. Review the latest layout before saving.");if(!editableStatus(b.status))throw new StudioExportError("Project is read-only.");
 const updated=await tx.book.update({where:{id},data:{generationSettings:json(mergeStudio(b.generationSettings,{composer:layout})),updatedAt:new Date(Math.max(Date.now(),b.updatedAt.getTime()+1))}});return {revision:updated.updatedAt.toISOString()};});
}
export async function createStudioExport(owner:string,bookId:string,revision:string,token:string,acknowledged:boolean,key:string){
 const id="studio-"+digest([owner,key]).slice(0,48),keyDigest=digest([bookId,revision,token,acknowledged]);
 const prior=await prisma.export.findFirst({where:{id,userId:owner}});if(prior){if(snapshotOf(prior.options)?.keyDigest!==keyDigest)throw new StudioExportError("Export key already used for different options");return prior.id;}
 if(!await prisma.book.findFirst({where:{id:bookId,userId:owner}}))throw new StudioExportError("Project unavailable",404);
 await withOwnedBookLock(bookId,owner,async tx=>{const exists=await tx.export.findUnique({where:{id}});if(exists){if(exists.userId!==owner||snapshotOf(exists.options)?.keyDigest!==keyDigest)throw new StudioExportError("Export key conflict");return;}
 const b=await tx.book.findUniqueOrThrow({where:{id:bookId}});const source=await readSource(bookId,owner,tx);if(!source||source.revision!==revision)throw new StudioExportError("Stale preflight: run checks again");
 const stored=planSchema.safeParse(studioMetadata(b.generationSettings).composer);
 const plan=compose(source,stored.success?stored.data:defaultLayout(b.generationSettings));
 if(digest(plan)!==token)throw new StudioExportError("Stale preflight: run checks again");
 if(plan.errors.length||plan.warnings.length&&!acknowledged)throw new StudioExportError("Resolve blockers and acknowledge warnings before export");
 const options:Snapshot={studio:1,keyDigest,preflight:token,...(acknowledged?{acknowledgedAt:new Date().toISOString()}:{}),plan,files:[]};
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
 const files:FileInfo[]=[];const created:string[]=[];
 try{const kinds:FileInfo["kind"][]=snapshot.plan.answerPages.length?["interior","answers"]:["interior"];
 for(const kind of kinds){const retained=snapshot.files.find(f=>f.kind===kind);if(retained&&await fileAvailable(id,retained)){files.push(retained);continue;}const buffer=await renderPlan(snapshot.plan,kind==="answers");const name=lease+"-"+kind+".pdf",target=filePath(id,name);await fs.mkdir(path.dirname(target),{recursive:true});const temp=target+".tmp";const handle=await fs.open(temp,"wx");created.push(temp);try{await handle.writeFile(buffer);}finally{await handle.close();}await fs.rename(temp,target);created.push(target);files.push({kind,name,bytes:buffer.length,sha256:requireHash(buffer)});}
 const done=await prisma.export.updateMany({where:{id,userId:owner,status:"processing",options:{equals:json(claimed)}},data:{status:"completed",filesize:files.reduce((n,f)=>n+f.bytes,0),completedAt:new Date(),url:"/api/exports/"+id+"/download",options:json({...snapshot,files})}});
 if(!done.count)throw Error("Export claim lost");return await record(owner,id);
 }catch{for(const file of created)await fs.unlink(file).catch(()=>{});await prisma.export.updateMany({where:{id,userId:owner,status:"processing",options:{equals:json(claimed)}},data:{status:"failed",options:json({...snapshot,error:"Rendering or local storage failed. Retry the retained snapshot."})}}).catch(()=>{});return await record(owner,id);}
}
export async function fileAvailable(id:string,f:FileInfo){
 try{const target=filePath(id,f.name),info=await fs.lstat(target);if(!info.isFile()||info.isSymbolicLink()||info.size!==f.bytes)return false;
 const bytes=await fs.readFile(target);return requireHash(bytes)===f.sha256&&bytes.subarray(0,5).toString()==="%PDF-"&&bytes.subarray(-1024).includes(Buffer.from("%%EOF"));
 }catch{return false;}
}
export async function studioDetails(owner:string,id:string){const row=await record(owner,id),s=snapshotOf(row.options);if(!s)return {id:row.id,bookId:row.bookId,status:row.status,format:row.format,createdAt:row.createdAt,files:[],legacy:true};const files=await Promise.all(s.files.map(async f=>({kind:f.kind,bytes:f.bytes,sha256:f.sha256,available:await fileAvailable(id,f)})));
 let currentInterior:boolean|null=null;
 if(row.status==="completed")try{currentInterior=sameInterior(s.plan,(await currentPlan(owner,row.bookId)).plan);}catch{/* Unknown is not current. */}
 return {currentInterior,id:row.id,bookId:row.bookId,status:row.status==="completed"&&files.some(f=>!f.available)?"expired":row.status,format:row.format,title:s.plan.title,revision:s.plan.revision,layout:s.plan.layout,pageCount:s.plan.pages.length,answerPageCount:s.plan.answerPages.length,width:s.plan.width,height:s.plan.height,createdAt:row.createdAt,completedAt:row.completedAt,files,errors:s.plan.errors,warnings:s.plan.warnings,acknowledgedAt:s.acknowledgedAt,error:s.error,legacy:false};}
export async function downloadStudio(owner:string,id:string,kind:string){const row=await record(owner,id),s=snapshotOf(row.options);if(!s||row.status!=="completed")throw new StudioExportError("Export not ready");const f=s.files.find(f=>f.kind===kind);if(!f||!await fileAvailable(id,f))throw new StudioExportError("File missing; retry this snapshot",404);const buffer=await fs.readFile(filePath(id,f.name));if(requireHash(buffer)!==f.sha256||buffer.subarray(0,5).toString()!=="%PDF-"||!buffer.subarray(-1024).includes(Buffer.from("%%EOF")))throw new StudioExportError("File integrity check failed; retry snapshot");return {buffer,title:s.plan.title+(kind==="answers"?" answers":"")};}

export async function removeStudioFiles(owner:string,id:string){
 const row=await record(owner,id),s=snapshotOf(row.options);
 if(!s||!["completed","expired","failed"].includes(row.status))throw new StudioExportError("Only terminal studio exports can have files removed");
 const changed=await prisma.export.updateMany({where:{id,userId:owner,status:row.status,options:{equals:json(s)}},data:{status:"expired",url:null}});
 if(!changed.count)throw new StudioExportError("Export changed; refresh");
 for(const f of s.files)try{await fs.unlink(filePath(id,f.name));}catch(e){if((e as NodeJS.ErrnoException).code!=="ENOENT")throw new StudioExportError("History retained, but some local files could not be removed. Retry removal.",503);}
 return studioDetails(owner,id);
}
export async function enqueueStudioExport(owner:string,id:string,retry=false){
 const row=await record(owner,id),s=snapshotOf(row.options);
 if(!s)throw new StudioExportError("Legacy export has no retained snapshot");
 if(!retry&&row.status==="completed")return;
 if(row.status==="processing"&&Date.now()-(s.started??0)<300000)return;
 const {exportQueue}=await import("@/lib/queue");
 const queueId="render-"+id;
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  await Promise.race([(async()=>{const existing=await exportQueue.getJob(queueId);if(existing){const state=await existing.getState();if(state==="completed"||state==="failed"){await existing.retry(state);}return;}await exportQueue.add("render-studio",{id,owner},{jobId:queueId,attempts:1});})(),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("Queue unavailable")),12000)})]);
 }catch{
  await prisma.export.updateMany({where:{id,userId:owner,status:{in:["pending","failed","blocked"]}},data:{status:"blocked",options:json({...s,error:"Export queue unavailable; retry the retained snapshot."})}}).catch(()=>{});
  throw new StudioExportError("Export queue unavailable; open Exports and retry the retained snapshot",503);
 }finally{if(timer)clearTimeout(timer);}
}
