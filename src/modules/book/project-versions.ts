import {readMixed,mixedSlot,mixedSlotValid,mixedIntegrity} from "@/lib/mixed-book";
import {prisma} from "@/lib/prisma";
import {withOwnedBookLock} from "./book-lock";
import {ProjectConflict,ProjectMissing} from "./project.service";
import {editableStatus,studioMetadata} from "@/lib/project-contract";
import {validatePuzzleContent,isCompleteBook,puzzleContentIdentity} from "@/lib/book-integrity";
import {SolutionGenerator} from "@/modules/puzzle/solution-generator";
import type {Prisma} from "@prisma/client";
const json=(v:unknown)=>v as Prisma.InputJsonValue;
const gridKey=puzzleContentIdentity;
function answerFor(value:unknown){
 const d=value as {grid:string[][];placedWords:Parameters<typeof SolutionGenerator.generateSolution>[1]};
 try{const snapshot=(value as {_studioAnswer?:unknown})._studioAnswer;if(snapshot)return validatePuzzleContent(value,snapshot).length?null:snapshot;if(["sudoku","maze","word-scramble","crossword","secret-code","kakuro","nonogram","mirror-drawing","odd-one-out"].includes((value as {engine?:string})?.engine??""))return null;const answer=SolutionGenerator.generateSolution(d.grid,d.placedWords);const safe={grid:answer.grid,words:answer.words};return validatePuzzleContent(value,safe).length?null:safe;}catch{return null;}
}
async function versionsFor(tx:Prisma.TransactionClient,bookId:string,linkId:string){
 const link=await tx.bookPuzzle.findFirst({where:{id:linkId,bookId},include:{puzzleVersion:true}});
 if(!link)throw new ProjectMissing("Puzzle unavailable");
 const requests=await tx.regenerationRequest.findMany({where:{bookId,reason:{startsWith:"studio:"+linkId+":"}},orderBy:{requestedAt:"desc"}});
 const ids=[link.puzzleVersionId,...requests.filter(r=>r.status==="completed").map(r=>r.reason.slice(("studio:"+linkId+":").length))];
 const puzzleIds=[link.puzzleId,...requests.filter(r=>r.status==="completed").flatMap(r=>[r.puzzleId,r.newPuzzleId].filter((id):id is string=>Boolean(id)))];
 const versions=await tx.puzzleVersion.findMany({where:{OR:[{id:{in:ids}},{puzzleId:{in:[...new Set(puzzleIds)]}}]},include:{puzzle:true},orderBy:{createdAt:"desc"}});
 return {link,requests,versions};
}
export async function listVersions(owner:string,bookId:string,linkId:string){
 if(!await prisma.book.findFirst({where:{id:bookId,userId:owner},select:{id:true}}))throw new ProjectMissing("Project unavailable");
 const {link,requests,versions}=await versionsFor(prisma,bookId,linkId);
 const candidate=requests.find(r=>r.status==="candidate");
 const cv=candidate?.newPuzzleId?await prisma.puzzleVersion.findFirst({where:{puzzleId:candidate.newPuzzleId},orderBy:{versionNumber:"desc"}}):null;
 return {activeVersion:link.puzzleVersionId,history:versions.map(v=>({id:v.id,createdAt:v.createdAt,data:v.data,restorable:Boolean(answerFor(v.data))})),candidate:cv&&candidate?{id:candidate.id,versionId:cv.id,data:cv.data,answer:answerFor(cv.data)}:null};
}
export async function changeVersion(owner:string,bookId:string,linkId:string,input:{action:"accept"|"discard"|"restore";id:string;revision:string}){
 if(!await prisma.book.findFirst({where:{id:bookId,userId:owner},select:{id:true}}))throw new ProjectMissing("Project unavailable");
 await withOwnedBookLock(bookId,owner,async tx=>{
 const b=await tx.book.findUniqueOrThrow({where:{id:bookId}});if(b.updatedAt.toISOString()!==input.revision||!editableStatus(b.status))throw new ProjectConflict("Project changed or is read-only; refresh");
 const {link,requests,versions}=await versionsFor(tx,bookId,linkId);
 const candidate=requests.find(r=>r.id===input.id&&r.status==="candidate"&&r.reason==="studio:"+linkId+":"+link.puzzleVersionId);
 if(input.action==="discard"){if(!candidate)throw new ProjectConflict("Candidate unavailable");await tx.regenerationRequest.update({where:{id:candidate.id},data:{status:"discarded",processedAt:new Date()}});return;}
 const version=input.action==="accept"&&candidate?.newPuzzleId?await tx.puzzleVersion.findFirst({where:{puzzleId:candidate.newPuzzleId},include:{puzzle:true},orderBy:{versionNumber:"desc"}}):input.action==="restore"?versions.find(v=>v.id===input.id):null;
 if(!version)throw new ProjectConflict("Version unavailable");
 if(version.id===link.puzzleVersionId)return;
 const mix=readMixed(studioMetadata(b.generationSettings).engine);
 if(mix&&(!mixedSlotValid(mix,version.data)||mixedSlot(version.data)!==mixedSlot(link.puzzleVersion.data)))throw new ProjectConflict("Replacement must preserve the planned puzzle type and slot");
 const answer=answerFor(version.data);if(!answer)throw new ProjectConflict("Historical answer cannot be verified; existing puzzle preserved");
 const others=await tx.bookPuzzle.findMany({where:{bookId,id:{not:linkId}},include:{puzzleVersion:true}});
 if(others.some(p=>gridKey(p.puzzleVersion.data)===gridKey(version.data)))throw new ProjectConflict("Duplicate grid; existing puzzle preserved");
 await tx.bookPuzzle.update({where:{id:linkId},data:{puzzleId:version.puzzleId,puzzleVersionId:version.id}});
 await tx.puzzleVersion.update({where:{id:version.id},data:{isActive:true}});
 await tx.solution.upsert({where:{bookPuzzleId:linkId},create:{bookPuzzleId:linkId,data:json(answer),isValid:true,validatedAt:new Date()},update:{data:json(answer),isValid:true,validatedAt:new Date()}});
 if(candidate)await tx.regenerationRequest.update({where:{id:candidate.id},data:{status:"completed",processedAt:new Date()}});
 else await tx.regenerationRequest.create({data:{bookId,puzzleId:link.puzzleId,newPuzzleId:version.puzzleId,reason:"studio:"+linkId+":"+link.puzzleVersionId,status:"completed",processedAt:new Date()}});
 const all=await tx.bookPuzzle.findMany({where:{bookId},include:{puzzleVersion:true,solution:true}});
 const invalid=all.filter(p=>p.puzzleId!==p.puzzleVersion.puzzleId||p.solution?.isValid===false||validatePuzzleContent(p.puzzleVersion.data,p.solution?.data).length>0).length+all.length-new Set(all.map(p=>gridKey(p.puzzleVersion.data))).size+(mix?mixedIntegrity(mix,all.map(p=>p.puzzleVersion.data)):0);
 await tx.book.update({where:{id:bookId},data:{status:isCompleteBook(b.puzzleCount,all.length,invalid)?"ready":"failed"}});
 });
 const {QualityReportService}=await import("@/modules/quality/quality-report.service");await QualityReportService.generateReport(bookId).catch(()=>null);
}
