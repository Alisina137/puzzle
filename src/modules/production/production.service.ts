import {prisma} from "@/lib/prisma";
import {Prisma,type ProductionBatch,type ProductionChild,type Book} from "@prisma/client";
import {createHash,randomUUID} from "node:crypto";
import {recipeSchema,variantInput,type Recipe} from "@/lib/production-contract";
import {prepareProject} from "@/modules/book/project.service";
import {studioMetadata} from "@/lib/project-contract";
import {enqueueBookGeneration} from "@/modules/generation/enqueue";
import {currentPlan,createStudioExport,enqueueStudioExport,downloadStudio,StudioExportError} from "@/modules/export/studio-export";
import {createCoverAsset} from "@/modules/export/cover.service";

export class ProductionError extends Error{constructor(message:string,public status=409){super(message)}}
export const json=(v:unknown)=>JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
export function hash(v:unknown){const normalize=(x:unknown):unknown=>Array.isArray(x)?x.map(normalize):x&&typeof x==="object"?Object.fromEntries(Object.entries(x).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,normalize(v)])):x;return createHash("sha256").update(JSON.stringify(normalize(v))).digest("hex");}
const idFor=(kind:string,owner:string,key:string)=>kind+"-"+hash([owner,key]).slice(0,48);
const states=["waiting","generating","exporting"];
function identity(b:Pick<Book,"title"|"theme"|"puzzleCount"|"targetAudience"|"difficultyLevel"|"generationSettings">|Prisma.BookUncheckedCreateInput){const m=studioMetadata(b.generationSettings);return hash([b.title,b.theme,b.puzzleCount,b.targetAudience,b.difficultyLevel,m.engine,m.composer,m.layout,m.productType,m.rightsApproved]);}
const ownerLock=async (tx:Prisma.TransactionClient,owner:string)=>{await tx.$queryRaw`SELECT id FROM users WHERE id=${owner} FOR UPDATE`;};
export async function recipes(owner:string){return prisma.productionRecipe.findMany({where:{userId:owner,archived:false},orderBy:[{updatedAt:"desc"},{id:"desc"}],take:100});}
export async function recipe(owner:string,id:string){const r=await prisma.productionRecipe.findFirst({where:{id,userId:owner}});if(!r)throw new ProductionError("Recipe unavailable",404);return r;}
export async function saveRecipe(owner:string,config:Recipe,key:string,id?:string,revision?:string){
 if(id){const r=await recipe(owner,id);if(r.archived)throw new ProductionError("Recipe is archived");const result=await prisma.productionRecipe.updateMany({where:{id,userId:owner,updatedAt:revision?new Date(revision):new Date(0),archived:false},data:{name:config.name,config:json(config),updatedAt:new Date(Math.max(Date.now(),r.updatedAt.getTime()+1))}});if(!result.count)throw new ProductionError("Recipe changed; reload");return recipe(owner,id);}
 const rid=idFor("recipe",owner,key);return prisma.$transaction(async tx=>{await ownerLock(tx,owner);const old=await tx.productionRecipe.findUnique({where:{id:rid}});if(old){if(old.userId!==owner||hash(old.config)!==hash(config))throw new ProductionError("Request key already used");return old;}if(await tx.productionRecipe.count({where:{userId:owner,archived:false}})>=100)throw new ProductionError("Archive a recipe before creating another (100 active limit)");return tx.productionRecipe.create({data:{id:rid,userId:owner,name:config.name,config:json(config)}});});
}
export async function archiveRecipe(owner:string,id:string){await recipe(owner,id);return prisma.productionRecipe.updateMany({where:{id,userId:owner},data:{archived:true}});}
export async function batchDetails(owner:string,id:string){const b=await prisma.productionBatch.findFirst({where:{id,userId:owner},include:{children:{orderBy:{position:"asc"},include:{book:{select:{id:true,title:true,status:true,puzzleCount:true,qualityScore:true,_count:{select:{bookPuzzles:true}}}}}}}});if(!b)throw new ProductionError("Batch unavailable",404);return b;}
export async function batches(owner:string){return prisma.productionBatch.findMany({where:{userId:owner,archived:false},orderBy:[{updatedAt:"desc"},{id:"desc"}],take:100,include:{children:{select:{status:true}}}});}
export async function startBatch(owner:string,recipeId:string,key:string,revision:string){
 const id=idFor("batch",owner,key),requestHash=hash([recipeId,revision]),existing=await prisma.productionBatch.findFirst({where:{id,userId:owner}});
 if(existing){if(existing.requestHash!==requestHash)throw new ProductionError("Batch request key already used");return batchDetails(owner,id);}
 const r=await recipe(owner,recipeId);if(r.archived||r.updatedAt.toISOString()!==revision)throw new ProductionError("Recipe changed or archived; review it again");const config=recipeSchema.parse(r.config);
 // Resolve every versioned resource before any book is created. The transaction
 // publishes all frozen project drafts and child records together or none.
 const prepared:Prisma.BookUncheckedCreateInput[]=[],seeds:number[]=[],used=new Set<number>();
 for(let i=0;i<config.variants.length;i++){let seed=Buffer.from(hash([id,i]),"hex").readInt32LE();while(used.has(seed))seed=(seed+1)|0;used.add(seed);seeds.push(seed);
 const input=variantInput(config,i,seed),book=await prepareProject(owner,input,idFor("project",owner,id+"-"+i));if(studioMetadata(book.generationSettings).rightsApproved===false)throw new ProductionError("Approve all resource rights before running production");prepared.push(book);}
 await prisma.$transaction(async tx=>{await ownerLock(tx,owner);const prior=await tx.productionBatch.findUnique({where:{id}});if(prior){if(prior.userId!==owner||prior.requestHash!==requestHash)throw new ProductionError("Batch request conflict");return;}const fresh=await tx.productionRecipe.findFirst({where:{id:recipeId,userId:owner,archived:false,updatedAt:new Date(revision)}});if(!fresh)throw new ProductionError("Recipe changed; retry after review");if(await tx.productionBatch.count({where:{userId:owner,status:"active"}}))throw new ProductionError("Finish or cancel your active batch first");
 await tx.productionBatch.create({data:{id,userId:owner,recipeId,name:config.name,requestHash,config:json(config)}});
 for(let i=0;i<prepared.length;i++){const book=await tx.book.create({data:prepared[i]});await tx.productionChild.create({data:{id:id+"-"+(i+1),batchId:id,bookId:book.id,position:i,seed:seeds[i],configHash:identity(book)}});}
 },{timeout:60000});return batchDetails(owner,id);
}
export async function cancelRemaining(owner:string,id:string){
 await batchDetails(owner,id);await prisma.$transaction(async tx=>{await ownerLock(tx,owner);await tx.productionBatch.updateMany({where:{id,userId:owner,status:"active"},data:{canceled:true}});await tx.productionChild.updateMany({where:{batchId:id,status:"waiting"},data:{status:"canceled",error:null}});});return batchDetails(owner,id);
}
export async function retryChild(owner:string,id:string,childId:string){
 await batchDetails(owner,id);await prisma.$transaction(async tx=>{await ownerLock(tx,owner);const b=await tx.productionBatch.findFirst({where:{id,userId:owner}});if(!b||b.archived)throw new ProductionError("Batch unavailable",404);if(b.status==="active")throw new ProductionError("Finish current batch work before retrying");if(await tx.productionBatch.count({where:{userId:owner,status:"active"}}))throw new ProductionError("Finish your other active batch first");
 const c=await tx.productionChild.findFirst({where:{id:childId,batchId:id,status:"failed"},include:{book:true}});if(!c)throw new ProductionError("Only failed products can be retried");if(c.attempt>=5)throw new ProductionError("Retry limit reached; open the project for manual review");if(identity(c.book)!==c.configHash)throw new ProductionError("Frozen configuration changed; create a new batch variant");await tx.productionChild.update({where:{id:c.id},data:{status:"waiting",attempt:{increment:1},jobId:null,exportId:null,coverId:null,error:null}});await tx.productionBatch.update({where:{id},data:{status:"active",canceled:false}});});return batchDetails(owner,id);
}
export async function archiveBatch(owner:string,id:string){await batchDetails(owner,id);const r=await prisma.productionBatch.updateMany({where:{id,userId:owner,status:{not:"active"}},data:{archived:true}});if(!r.count)throw new ProductionError("Finish the batch before archiving");}
async function fail(c:ProductionChild,message:string){await prisma.productionChild.updateMany({where:{id:c.id,attempt:c.attempt,status:{in:states}},data:{status:"failed",error:message.slice(0,300)}});}
async function finish(b:ProductionBatch){const children=await prisma.productionChild.findMany({where:{batchId:b.id},select:{status:true}});if(children.some(c=>states.includes(c.status)))return;const all=children.every(c=>c.status==="ready"),any=children.some(c=>c.status==="ready"),failed=children.some(c=>c.status==="failed");await prisma.productionBatch.updateMany({where:{id:b.id,status:"active",lease:b.lease},data:{status:all?"completed":any?"partial":failed?"failed":"canceled"}});}
async function advance(b:ProductionBatch){
 let c=await prisma.productionChild.findFirst({where:{batchId:b.id,status:{in:["generating","exporting"]}},orderBy:{position:"asc"}});
 if(!c){if(b.canceled){await prisma.productionChild.updateMany({where:{batchId:b.id,status:"waiting"},data:{status:"canceled"}});return finish(b);}
 const next=await prisma.productionChild.findFirst({where:{batchId:b.id,status:"waiting"},orderBy:{position:"asc"}});if(!next)return finish(b);
 // Lock owner row against simultaneous cancellation before claiming a child.
 const claimed=await prisma.$transaction(async tx=>{await ownerLock(tx,b.userId);const current=await tx.productionBatch.findUnique({where:{id:b.id}});if(!current||current.canceled||current.lease!==b.lease)return false;return !!(await tx.productionChild.updateMany({where:{id:next.id,status:"waiting"},data:{status:"generating"}})).count;});if(!claimed)return;c={...next,status:"generating"};}
 const book=await prisma.book.findFirst({where:{id:c.bookId,userId:b.userId}});if(!book||identity(book)!==c.configHash){await fail(c,"Frozen project configuration changed or is unavailable.");return finish(b);}
 try{
 if(c.status==="generating"){
   if(["ready","exported"].includes(book.status)){const plan=await currentPlan(b.userId,book.id),config=recipeSchema.parse(b.config);if(plan.plan.errors.length){await fail(c,"Interior preflight blocked: "+plan.plan.errors[0]);return finish(b);}if(plan.plan.warnings.length&&!config.acknowledgeWarnings){await fail(c,"Interior warnings require acknowledgement; review the project.");return finish(b);}
   const exportId=await createStudioExport(b.userId,book.id,plan.plan.revision,plan.token,config.acknowledgeWarnings,"production-"+c.id+"-"+c.attempt);await prisma.productionChild.update({where:{id:c.id},data:{status:"exporting",exportId}});await enqueueStudioExport(b.userId,exportId);return;}
   const job=c.jobId?await prisma.generationJob.findFirst({where:{id:c.jobId,bookId:book.id}}):null;
   if(job&&["failed","partial","blocked","canceled"].includes(job.status)){await fail(c,job.error||"Child generation stopped; retry this product.");return finish(b);}
   if(job&&["queued","running","cancel-requested"].includes(job.status))return;
   if(book.status==="archived"||book.status==="canceled"){await fail(c,"Project canceled or archived.");return finish(b);}
   const result=await enqueueBookGeneration(book.id,b.userId,true);await prisma.productionChild.update({where:{id:c.id},data:{jobId:result.jobId}});return;
 }
 if(!c.exportId){await fail(c,"Missing child export record");return finish(b);}
 const out=await prisma.export.findFirst({where:{id:c.exportId,bookId:book.id,userId:b.userId}});
 if(!out||["failed","blocked","expired"].includes(out.status)){await fail(c,"Interior export unavailable; retry this product.");return finish(b);}
 if(out.status==="pending"){await enqueueStudioExport(b.userId,out.id);return;}
 if(out.status!=="completed")return;
 await downloadStudio(b.userId,out.id,"interior");
 const config=recipeSchema.parse(b.config);let coverId=c.coverId;
 if(config.cover==="digital"&&!coverId){const digest=hash([c.id,c.attempt,"cover"]),uuid=digest.slice(0,8)+"-"+digest.slice(8,12)+"-"+digest.slice(12,16)+"-"+digest.slice(16,20)+"-"+digest.slice(20,32);const cover=await createCoverAsset(b.userId,book.id,book.updatedAt.toISOString(),"digital",undefined,undefined,false,"pdf","cover-"+uuid);coverId=cover.id;}
 await prisma.productionChild.update({where:{id:c.id},data:{status:"ready",coverId,error:null}});await finish(b);
 }catch(e){await fail(c,e instanceof StudioExportError?e.message:"Child generation or export failed; retry this product.");await finish(b);}
}
export async function tickBatches(){
 const now=new Date(),rows=await prisma.productionBatch.findMany({where:{status:"active",OR:[{leaseUntil:null},{leaseUntil:{lt:now}}]},orderBy:{updatedAt:"asc"},take:5});
 for(const row of rows){const lease=randomUUID(),claim=await prisma.productionBatch.updateMany({where:{id:row.id,status:"active",OR:[{leaseUntil:null},{leaseUntil:{lt:now}}]},data:{lease,leaseUntil:new Date(Date.now()+180000)}});if(!claim.count)continue;try{await advance({...row,lease});}finally{await prisma.productionBatch.updateMany({where:{id:row.id,lease},data:{lease:null,leaseUntil:null}});}}
}
