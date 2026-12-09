import {PrismaClient} from "@prisma/client";
import {databaseUrl} from "../src/lib/database-url.ts";
import {validatePuzzle,puzzleIdentity} from "../src/lib/book-integrity.ts";
import {safeErrorCode} from "../src/lib/read-retry.ts";
const prisma=new PrismaClient({datasourceUrl:databaseUrl(process.env.DATABASE_URL)});
try{
  const books=await prisma.book.findMany({select:{id:true,status:true,puzzleCount:true,generationSettings:true,bookPuzzles:{select:{id:true,puzzleId:true,puzzleVersion:{select:{puzzleId:true,data:true}},solution:{select:{data:true,isValid:true}}}}}});
  let mismatches=0,invalid=0,duplicates=0,total=0,incompleteProjects=0;
  for(const b of books){
    const actual=b.bookPuzzles.length;total+=actual;
    const bad=b.bookPuzzles.filter(p=>p.puzzleVersion.puzzleId!==p.puzzleId||p.solution?.isValid===false||validatePuzzle(p.puzzleVersion.data,p.solution?.data).length>0).length;
    const dup=actual-new Set(b.bookPuzzles.map(p=>puzzleIdentity(p.puzzleVersion.data))).size;
    const status=b.status==="archived"?(b.generationSettings?._studio?.previousStatus??"archived"):b.status;
    const expectedPartial=actual<b.puzzleCount&&["draft","pending","generating","failed","canceled","cancel-requested"].includes(status);
    if(expectedPartial)incompleteProjects++;
    if(actual!==b.puzzleCount&&!expectedPartial)mismatches++;
    invalid+=bad;duplicates+=dup;
    if((actual!==b.puzzleCount&&!expectedPartial)||bad||dup)console.log(JSON.stringify({bookId:b.id,expected:b.puzzleCount,actual,invalid:bad,duplicateGrids:dup,action:actual<b.puzzleCount?"Fill missing puzzles or explicitly keep saved count":actual>b.puzzleCount?"Explicitly keep all saved puzzles":"Inspect solutions; regenerate only with owner approval"}));
  }
  console.log(JSON.stringify({books:books.length,puzzles:total,countMismatches:mismatches,invalidSolutions:invalid,duplicateGrids:duplicates,incompleteProjects}));
  if(mismatches||invalid||duplicates)process.exitCode=2;
}catch(error){console.error("Integrity audit unavailable ["+safeErrorCode(error)+"]");process.exitCode=1;}
finally{await prisma.$disconnect();}
