import {mixSchedule,type FrozenMix} from "@/lib/mixed-book";
import {engineRegistry} from "@/lib/engines/registry";
import {subSeed} from "@/lib/engines/word-search";
import {getMirrorAsset} from "@/modules/library/mirror-assets.service";
import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {snapshotResource,ResourceError} from "@/modules/library/resource.service";
import {randomBytes,createHash,randomUUID} from "node:crypto";
import {withOwnedBookLock} from "./book-lock";
import {mergeStudio,studioMetadata,editableStatus,type ProjectInput,type ProjectLayout} from "@/lib/project-contract";
import {validatePuzzleContent,puzzleContentIdentity} from "@/lib/book-integrity";
import {ConfigTemplateService} from "@/modules/config";
export class ProjectConflict extends Error{}
export class ProjectRevisionConflict extends ProjectConflict{}
export class ProjectMissing extends Error{}
const hash=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex");
const json=(value:unknown)=>value as Prisma.InputJsonValue;
export async function createProject(owner:string,input:ProjectInput,key:string){
 const id="project-"+hash([owner,key]).slice(0,48),digest=hash(input);
 const existing=await prisma.book.findFirst({where:{id,userId:owner}});
 if(existing){if(studioMetadata(existing.generationSettings).createDigest!==digest)throw new ProjectConflict("Creation key already used for different settings");return existing;}
 const data=await prepareProject(owner,input,id);
 try{return await prisma.book.create({data});}
 catch(error){if(!(error instanceof Prisma.PrismaClientKnownRequestError)||error.code!=="P2002")throw error;const book=await prisma.book.findFirst({where:{id,userId:owner}});if(!book||studioMetadata(book.generationSettings).createDigest!==digest)throw new ProjectConflict("Creation key already used");return book;}
}
export async function prepareProject(owner:string,input:ProjectInput,id:string):Promise<Prisma.BookUncheckedCreateInput>{
 const digest=hash(input);
 const config=await ConfigTemplateService.getRecommendation(input.targetAudience,input.difficultyLevel);
 const snapshot=input.engine&&"source" in input.engine?await snapshotResource(owner,input.engine.source):null;
 const wordSettings=input.engine&&"source" in input.engine&&(input.engine.type==="word-search"||input.engine.type===undefined)?input.engine.settings:null;
 if(snapshot&&wordSettings&&snapshot.entries.filter(e=>e.normalized.length<=wordSettings.size&&e.normalized.length>=2).length<wordSettings.count)throw new ResourceError("Not enough distinct eligible words");
 const visual=input.engine?.type==="mirror-drawing"&&input.engine.assetId?await getMirrorAsset(owner,input.engine.assetId):null;
 if(visual&&input.engine?.type==="mirror-drawing"&&(visual.geometry.size!==input.engine.settings.size||visual.geometry.axis!==input.engine.settings.axis||input.puzzleCount!==1))throw new ResourceError("A private asset requires one puzzle and compatible grid and axis");
 const singleEngine=input.engine?("source" in input.engine?{type:input.engine.type==="word-scramble"?"word-scramble":input.engine.type==="crossword"?"crossword":input.engine.type==="secret-code"?"secret-code":"word-search",version:1,settings:input.engine.settings,seed:input.engine.seed??randomBytes(4).readInt32LE(),snapshot} :{type:input.engine.type==="odd-one-out"?"odd-one-out":input.engine.type==="mirror-drawing"?"mirror-drawing":input.engine.type==="nonogram"?"nonogram":input.engine.type==="kakuro"?"kakuro":input.engine.type==="sudoku"?"sudoku":"maze",version:1,settings:input.engine.settings,seed:input.engine.seed??randomBytes(4).readInt32LE(),...(visual?{visual}: {})}):null;
 if(input.engine?.type==="word-scramble"&&snapshot){const {count,minLength,maxLength}=input.engine.settings;const eligible=new Set(snapshot.entries.filter(e=>e.normalized.length>=minLength&&e.normalized.length<=maxLength&&/^[A-Z]{3,16}$/.test(e.normalized)&&new Set(e.normalized).size>1).map(e=>[...e.normalized].sort().join("")));if(eligible.size<count)throw new ResourceError("Not enough different scrambleable words for these settings");}
 if((input.engine?.type==="crossword"||input.engine?.type==="secret-code")&&snapshot){const config=input.engine.settings;const eligible=new Set(snapshot.entries.filter(e=>/^[A-Z]{3,15}$/.test(e.normalized)&&e.normalized.length>=config.minLength&&e.normalized.length<=config.maxLength).map(e=>e.normalized));if(eligible.size<config.count)throw new ResourceError("Not enough eligible distinct words for this engine");if(input.engine.type==="secret-code"){const letters=new Set([...eligible].flatMap(word=>[...word]));if(letters.size<input.engine.settings.revealed)throw new ResourceError("Not enough different letters for useful Secret Code hints");}}
 let mixed:FrozenMix|null=null;
 if(input.mix){
  const seed=input.mix.seed??randomBytes(4).readInt32LE(),sections=input.mix.sections;
  const vocabulary=sections.some(s=>["word-search","word-scramble","crossword","secret-code"].includes(s.type))?await snapshotResource(owner,{type:"system",id:input.theme}):null;
  mixed={type:"mixed",version:1,seed,order:input.mix.order,sections:sections.map((s,i)=>({...s,recipe:{type:s.type,version:1,seed:subSeed(seed,i,0),settings:engineRegistry[s.type].defaults(s.difficulty),...(["word-search","word-scramble","crossword","secret-code"].includes(s.type)?{snapshot:vocabulary}:{})}}))};
  if(mixSchedule(mixed).length!==input.puzzleCount)throw new ResourceError("Mixed book count mismatch");
 }
 const engine=mixed??singleEngine;
 const settings=mergeStudio(config??{}, {createDigest:digest,productType:input.productType,layout:input.layout,revision:0,...(input.composer?{composer:input.composer}:{}),...(engine?{engine,rightsApproved:snapshot?.approved??true}:{})});
 return {id,userId:owner,title:input.title,theme:snapshot?.name.slice(0,100)||input.theme,puzzleCount:input.puzzleCount,targetAudience:input.targetAudience,difficultyLevel:input.difficultyLevel,status:"draft",generationSettings:json(settings)};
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
  if(input.action==="delete"){if(b.status!=="archived"||input.confirmation!==b.title)throw new ProjectConflict("Archive the project and type its exact title");if(await tx.productionChild.findUnique({where:{bookId:id}}))throw new ProjectConflict("This project belongs to production history. Keep it archived.");if(await tx.export.count({where:{bookId:id}}))throw new ProjectConflict("This project has export history. Keep it archived to preserve its files.");await tx.book.delete({where:{id}});return {id,deleted:true};}
  if(input.action==="duplicate"){const duplicateId="project-"+hash([owner,id,input.key??randomUUID()]).slice(0,48);const prior=await tx.book.findFirst({where:{id:duplicateId,userId:owner}});if(prior)return prior;const copy=await tx.book.create({data:{id:duplicateId,userId:owner,title:b.title.slice(0,113)+" (copy)",theme:b.theme,puzzleCount:b.puzzleCount,status:"draft",targetAudience:b.targetAudience,difficultyLevel:b.difficultyLevel,generationSettings:json(mergeStudio(b.generationSettings,{createDigest:null,previousStatus:null,revision:0}))}});
   const source=await tx.bookPuzzle.findMany({where:{bookId:id},include:{puzzle:true,puzzleVersion:true,solution:true},orderBy:{position:"asc"}});
   if(source.some(p=>p.puzzleId!==p.puzzleVersion.puzzleId||!p.solution||p.solution.isValid===false||validatePuzzleContent(p.puzzleVersion.data,p.solution.data).length))throw new ProjectConflict("Repair invalid solutions before duplicating");
   if(new Set(source.map(p=>puzzleContentIdentity(p.puzzleVersion.data))).size!==source.length)throw new ProjectConflict("Repair duplicate puzzles before duplicating");
   const rows=source.map((p,i)=>({p,position:i,puzzleId:randomUUID(),versionId:randomUUID(),linkId:randomUUID(),data:json({...p.puzzleVersion.data as object,_studioAnswer:p.solution!.data})}));
   for(let i=0;i<rows.length;i+=25){
    const batch=rows.slice(i,i+25);
    await tx.puzzle.createMany({data:batch.map(({p,puzzleId,data})=>({id:puzzleId,type:p.puzzle.type,data,difficulty:p.puzzle.difficulty,difficultyScore:p.puzzle.difficultyScore,difficultyLabel:p.puzzle.difficultyLabel,validationStatus:p.puzzle.validationStatus,qualityMetrics:p.puzzle.qualityMetrics===null?Prisma.JsonNull:json(p.puzzle.qualityMetrics),fingerprint:p.puzzle.fingerprint,qualityScore:p.puzzle.qualityScore}))});
    await tx.puzzleVersion.createMany({data:batch.map(({puzzleId,versionId,data})=>({id:versionId,puzzleId,versionNumber:1,data,isActive:true}))});
    await tx.bookPuzzle.createMany({data:batch.map(({puzzleId,versionId,linkId,position})=>({id:linkId,bookId:copy.id,puzzleId,puzzleVersionId:versionId,position,displayNumber:position+1}))});
    await tx.solution.createMany({data:batch.map(({p,linkId})=>({bookPuzzleId:linkId,data:json(p.solution!.data),isValid:true,validatedAt:p.solution!.validatedAt}))});
   }
   return copy;
  }
  if(!editableStatus(b.status))throw new ProjectConflict("Project is read-only");
  return tx.book.update({where:{id},data:{title:input.title??b.title,generationSettings:json(mergeStudio(b.generationSettings,input.layout?{layout:input.layout}:{}))}});
 });
}
