import {PrismaClient} from "@prisma/client";
import {databaseUrl} from "../src/lib/database-url.ts";
import {inspectBookIntegrity} from "../src/lib/v1-integrity.ts";
import {safeErrorCode} from "../src/lib/read-retry.ts";
const prisma=new PrismaClient({datasourceUrl:databaseUrl(process.env.DATABASE_URL)});
try{
 let cursor,books=0,total=0,mismatches=0,invalid=0,duplicates=0,mixedInvalid=0,recipeInvalid=0,incompleteProjects=0;
 for(;;){
 const batch=await prisma.book.findMany({take:25,orderBy:{id:"asc"},...(cursor?{cursor:{id:cursor},skip:1}:{}),select:{id:true,status:true,puzzleCount:true,generationSettings:true,bookPuzzles:{orderBy:{position:"asc"},select:{id:true,puzzleId:true,position:true,displayNumber:true,puzzleVersion:{select:{puzzleId:true,data:true}},solution:{select:{data:true,isValid:true}}}}}});
 if(!batch.length)break;for(const b of batch){const r=inspectBookIntegrity(b);books++;total+=r.actual;mismatches+=Number(r.countMismatch);invalid+=r.invalid;duplicates+=r.duplicates;mixedInvalid+=r.mixedInvalid;recipeInvalid+=Number(r.recipeInvalid);incompleteProjects+=Number(r.incomplete);if(!r.valid)console.log(JSON.stringify({bookId:b.id,expected:r.expected,actual:r.actual,invalid:r.invalid,duplicateGrids:r.duplicates,mixedInvalid:r.mixedInvalid,recipeInvalid:r.recipeInvalid,action:"Inspect existing content; no records changed"}));}cursor=batch.at(-1).id;if(batch.length<25)break;
 }
 console.log(JSON.stringify({books,puzzles:total,countMismatches:mismatches,invalidSolutions:invalid,duplicateGrids:duplicates,mixedInvalid,recipeInvalid,incompleteProjects}));
 if(mismatches||invalid||duplicates||mixedInvalid||recipeInvalid)process.exitCode=2;
}catch(error){console.error("Integrity audit unavailable ["+safeErrorCode(error)+"]");process.exitCode=1;}
finally{await prisma.$disconnect();}
