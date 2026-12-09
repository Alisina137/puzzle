import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {createHash,randomUUID} from "node:crypto";
import {withOwnedBookLock} from "./book-lock";
import {mergeStudio,studioMetadata,editableStatus,type ProjectInput,type ProjectLayout} from "@/lib/project-contract";
import {ConfigTemplateService} from "@/modules/config";
export class ProjectConflict extends Error{}
export class ProjectMissing extends Error{}
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const json=(value:unknown)=>value as Prisma.InputJsonValue;
export async function createProject(owner:string,input:ProjectInput,key:string){
 const id="project-"+hash([owner,key]).slice(0,48),digest=hash(input);
 const config=await ConfigTemplateService.getRecommendation(input.targetAudience,input.difficultyLevel);
 const settings=mergeStudio(config??{}, {createDigest:digest,productType:input.productType,layout:input.layout,revision:0});
 const existing=await prisma.book.findFirst({where:{id,userId:owner}});
 if(existing){if(studioMetadata(existing.generationSettings).createDigest!==digest)throw new ProjectConflict("Creation key already used for different settings");return existing;}
 try{return await prisma.book.create({data:{id,userId:owner,title:input.title,theme:input.theme,puzzleCount:input.puzzleCount,targetAudience:input.targetAudience,difficultyLevel:input.difficultyLevel,status:"draft",generationSettings:json(settings)}});}
 catch(error){if(!(error instanceof Prisma.PrismaClientKnownRequestError)||error.code!=="P2002")throw error;const book=await prisma.book.findFirst({where:{id,userId:owner}});if(!book||studioMetadata(book.generationSettings).createDigest!==digest)throw new ProjectConflict("Creation key already used");return book;}
}
export async function mutateProject(owner:string,id:string,input:{action:"save"|"archive"|"restore"|"duplicate"|"delete";revision:string;title?:string;layout?:ProjectLayout;confirmation?:string;key?:string}){
 if(!await prisma.book.findFirst({where:{id,userId:owner},select:{id:true}}))throw new ProjectMissing("Project unavailable");
 return withOwnedBookLock(id,owner,async tx=>{
  const b=await tx.book.findUniqueOrThrow({where:{id}});
  if(b.updatedAt.toISOString()!==input.revision)throw new ProjectConflict("Project changed. Reload before saving.");
  const active=await tx.generationJob.count({where:{bookId:id,status:{in:["queued","running","cancel-requested"]}}});
  if(active||["pending","generating","cancel-requested","exporting"].includes(b.status))throw new ProjectConflict("Wait for active work to finish");
  if(input.action==="archive"){if(b.status==="archived")return b;return tx.book.update({where:{id},data:{status:"archived",generationSettings:json(mergeStudio(b.generationSettings,{previousStatus:b.status}))}});}
  if(input.action==="restore"){if(b.status!=="archived")throw new ProjectConflict("Project is not archived");const prior=studioMetadata(b.generationSettings).previousStatus;return tx.book.update({where:{id},data:{status:typeof prior==="string"&&["draft","ready","exported","failed","canceled"].includes(prior)?prior:"failed"}});}
  if(input.action==="delete"){if(b.status!=="archived"||input.confirmation!==b.title)throw new ProjectConflict("Archive the project and type its exact title");if(await tx.export.count({where:{bookId:id}}))throw new ProjectConflict("This project has export history. Keep it archived to preserve its files.");await tx.book.delete({where:{id}});return {id,deleted:true};}
  if(input.action==="duplicate"){const duplicateId="project-"+hash([owner,id,input.key??randomUUID()]).slice(0,48);const prior=await tx.book.findFirst({where:{id:duplicateId,userId:owner}});if(prior)return prior;return tx.book.create({data:{id:duplicateId,userId:owner,title:(b.title+" (copy)").slice(0,255),theme:b.theme,puzzleCount:b.puzzleCount,status:"draft",targetAudience:b.targetAudience,difficultyLevel:b.difficultyLevel,generationSettings:json(mergeStudio(b.generationSettings,{createDigest:null,previousStatus:null,revision:0}))}});}
  if(!editableStatus(b.status))throw new ProjectConflict("Project is read-only");
  return tx.book.update({where:{id},data:{title:input.title??b.title,generationSettings:json(mergeStudio(b.generationSettings,input.layout?{layout:input.layout}:{}))}});
 });
}
