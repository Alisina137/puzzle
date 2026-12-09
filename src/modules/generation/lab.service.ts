import {deflateRawSync,inflateRawSync} from "node:zlib";
import {createHmac,timingSafeEqual,randomBytes,createHash} from "node:crypto";
import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {generateWordSearch,validateStandard,subSeed,type Entry} from "@/lib/engines/word-search";
import {engineFor} from "@/lib/engines/registry";
import {snapshotResource,ResourceError} from "@/modules/library/resource.service";
import type {LabConfig} from "@/lib/engines/lab-contract";
import {withOwnedBookLock} from "@/modules/book/book-lock";
import {mergeStudio,studioMetadata,projectLayout} from "@/lib/project-contract";
import {QualityReportService} from "@/modules/quality/quality-report.service";
type Candidate=ReturnType<typeof generateWordSearch>;
type Snapshot=Awaited<ReturnType<typeof snapshotResource>>;
type Preview={owner:string;expires:number;seed:number;config:LabConfig;snapshot:Snapshot;items:Candidate[];nonce:string};
const json=(x:unknown)=>x as Prisma.InputJsonValue;
function mac(value:string){const secret=process.env.NEXTAUTH_SECRET;if(!secret)throw Error("Session configuration missing");return createHmac("sha256",secret).update("pfs-lab-v1:"+value).digest();}
export function signPreview(p:Preview){const encoded=deflateRawSync(Buffer.from(JSON.stringify(p))).toString("base64url");return encoded+"."+mac(encoded).toString("base64url");}
export function openPreview(token:string,owner:string):Preview{try{const parts=token.split(".");if(parts.length!==2||parts[0].length>1500000)throw Error();const sig=Buffer.from(parts[1],"base64url"),expected=mac(parts[0]);if(sig.length!==expected.length||!timingSafeEqual(sig,expected))throw Error();const p=JSON.parse(inflateRawSync(Buffer.from(parts[0],"base64url"),{maxOutputLength:4000000}).toString("utf8")) as Preview;if(p.owner!==owner||p.expires<=Date.now()||p.items.length!==p.config.batch||p.items.some(i=>validateStandard(i.data,i.answer).length))throw Error();return p;}catch{throw new ResourceError("Preview expired, invalid or not yours. Generate a fresh preview.",409)}}
export async function createPreview(owner:string,config:LabConfig){
 const snapshot=await snapshotResource(owner,config.source);
 const seed=config.seed??randomBytes(4).readInt32LE();const items:Candidate[]=[];const seen=new Set<string>();
 for(let slot=0;slot<config.batch;slot++){let item:Candidate|undefined;for(let attempt=0;attempt<8;attempt++){const c=engineFor("word-search")!.generate(config.settings,snapshot.entries,subSeed(seed,slot,attempt));const k=JSON.stringify(c.data.grid);if(!seen.has(k)){seen.add(k);item=c;break;}}if(!item)throw new ResourceError("Could not produce distinct puzzles; adjust settings");items.push(item);}
 const preview:Preview={owner,expires:Date.now()+86400000,seed,config,snapshot,items,nonce:randomBytes(16).toString("hex")};
 return {seed,expires:preview.expires,items,rightsApproved:snapshot.approved,source:snapshot.name,token:signPreview(preview)};
}
export async function savePreview(owner:string,token:string,title:string,layout:{pageSize:"A4"|"Letter";solutionPlacement:"back"|"after"},destination?:string,revision?:string){
 const p=openPreview(token,owner);const id="lab-"+createHash("sha256").update(owner+":"+p.nonce).digest("hex").slice(0,48);
 const engine={version:1,seed:p.seed,settings:p.config.settings,snapshot:p.snapshot};
 async function append(tx:Prisma.TransactionClient,bookId:string,offset:number){for(let i=0;i<p.items.length;i++){const item=p.items[i],data=json(item.data);const puzzle=await tx.puzzle.create({data:{type:"wordsearch",data,difficulty:item.difficultyScore.label.toLowerCase(),difficultyLabel:item.difficultyScore.label,difficultyScore:item.difficultyScore.score,qualityScore:100,qualityMetrics:json(item.difficultyScore.breakdown),validationStatus:"valid",fingerprint:createHash("sha256").update(JSON.stringify(item.data.grid)).digest("hex")}});const version=await tx.puzzleVersion.create({data:{puzzleId:puzzle.id,versionNumber:1,data:json({...item.data,_studioAnswer:item.answer}),isActive:true}});const link=await tx.bookPuzzle.create({data:{bookId,puzzleId:puzzle.id,puzzleVersionId:version.id,position:offset+i,displayNumber:offset+i+1}});await tx.solution.create({data:{bookPuzzleId:link.id,data:json(item.answer),isValid:true,validatedAt:new Date()}});}}
 if(destination){if(!await prisma.book.findFirst({where:{id:destination,userId:owner}}))throw new ResourceError("Destination unavailable",404);await withOwnedBookLock(destination,owner,async tx=>{const b=await tx.book.findUniqueOrThrow({where:{id:destination}});const meta=studioMetadata(b.generationSettings);const saved=Array.isArray(meta.labImports)?meta.labImports:[];if(saved.includes(p.nonce))return;if(b.status!=="draft"||b.updatedAt.toISOString()!==revision)throw new ResourceError("Destination must be an unchanged draft",409);const links=await tx.bookPuzzle.findMany({where:{bookId:b.id},include:{puzzleVersion:true},orderBy:{position:"asc"}});const limit=meta.productType==="worksheet"?10:300;if(Math.max(b.puzzleCount,links.length+p.items.length)>limit)throw new ResourceError("Project limit exceeded");if(links.some(l=>p.items.some(i=>JSON.stringify(i.data.grid)===JSON.stringify((l.puzzleVersion.data as {grid?:unknown}).grid))))throw new ResourceError("Duplicate puzzle already in project",409);
 const existing=meta.engine as typeof engine|undefined;if((existing||links.length)&&(!existing||JSON.stringify(existing.snapshot)!==JSON.stringify(engine.snapshot)||JSON.stringify(existing.settings)!==JSON.stringify(engine.settings)))throw new ResourceError("Select a draft with matching resource and settings",409);
 await append(tx,b.id,links.length);const count=links.length+p.items.length;await tx.book.update({where:{id:b.id},data:{puzzleCount:Math.max(b.puzzleCount,count),status:count>=b.puzzleCount?"ready":"draft",generationSettings:json(mergeStudio(b.generationSettings,{engine:existing||engine,rightsApproved:meta.rightsApproved!==false&&p.snapshot.approved,labImports:[...saved,p.nonce]}))}});});await QualityReportService.generateReport(destination).catch(()=>null);return {id:destination};}
 await prisma.$transaction(async tx=>{await tx.$queryRaw`SELECT id FROM users WHERE id=${owner} FOR UPDATE`;const existing=await tx.book.findFirst({where:{id,userId:owner}});if(existing)return;await tx.book.create({data:{id,userId:owner,title,theme:p.snapshot.name.slice(0,100),puzzleCount:p.items.length,status:"ready",targetAudience:p.config.audience,difficultyLevel:p.config.difficulty,generationSettings:json(mergeStudio({}, {productType:"worksheet",layout,engine,rightsApproved:p.snapshot.approved,labImports:[p.nonce]})),qualityScore:100}});await append(tx,id,0);},{timeout:30000});await QualityReportService.generateReport(id).catch(()=>null);return {id};
}
