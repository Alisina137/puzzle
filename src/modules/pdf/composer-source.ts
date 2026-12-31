import {readMixed} from "@/lib/mixed-book";
import {prisma} from "@/lib/prisma";
import {studioMetadata} from "@/lib/project-contract";
import type {Prisma} from "@prisma/client";
import type {SourceBook} from "./composer";
export async function readSource(id:string,owner:string,tx:Prisma.TransactionClient=prisma):Promise<SourceBook|null>{
 const b=await tx.book.findFirst({where:{id,userId:owner},include:{bookPuzzles:{orderBy:{position:"asc"},include:{puzzle:true,puzzleVersion:true,solution:true}}}});
 if(!b)return null;
 const mix=readMixed(studioMetadata(b.generationSettings).engine);
 return {...(mix?{mix}:{}),title:b.title,theme:b.theme,revision:b.updatedAt.toISOString(),count:b.puzzleCount,status:b.status,rights:studioMetadata(b.generationSettings).rightsApproved!==false,slots:b.bookPuzzles.map(p=>({id:p.id,puzzleId:p.puzzleId,versionId:p.puzzleVersionId,versionPuzzleId:p.puzzleVersion.puzzleId,number:p.displayNumber,data:p.puzzleVersion.data,answer:p.solution?.data??null,valid:!!p.solution&&p.solution.isValid!==false,type:p.puzzle.type,difficulty:p.puzzle.difficulty??undefined,qualityScore:p.puzzle.qualityScore===null?undefined:Number(p.puzzle.qualityScore)}))};
}
