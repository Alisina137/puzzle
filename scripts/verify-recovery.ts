import {studioMetadata} from "../src/lib/project-contract";
import {prisma} from "../src/lib/prisma";
import {PDFGenerator} from "../src/modules/pdf/pdf-generator";
import {safeErrorCode} from "../src/lib/read-retry";

/** Read-only verification: no export history, disk writes, or database changes. */
async function main(){
  if(!process.env.DATABASE_URL)throw new Error("DATABASE_URL is required");
  const ids=process.argv.slice(2);
  const books=await prisma.book.findMany({
    where:ids.length?{id:{in:ids}}:{status:{in:["ready","exported"]}},
    select:{id:true,userId:true,puzzleCount:true,generationSettings:true,qualityReport:{select:{totalPuzzles:true,validPuzzles:true,verifiedSolutions:true,duplicates:true}}},
    orderBy:{id:"asc"}
  });
  if(!books.length||ids.some(id=>!books.some(b=>b.id===id)))throw new Error("No books or unknown requested book ID");
  const notSelected=ids.length?0:await prisma.book.count({where:{status:{notIn:["ready","exported"]}}});
  if(notSelected)console.log(JSON.stringify({notSelected,reason:"Draft, incomplete and archived projects excluded from default export verification; use explicit IDs for archived ready books."}));
  let passed=0,failed=0,puzzles=0,pages=0,rightsBlocked=0;
  for(const b of books){
    if(!ids.length&&studioMetadata(b.generationSettings).rightsApproved===false){rightsBlocked++;console.log(JSON.stringify({bookId:b.id,status:"BLOCKED",reason:"Resource rights review required"}));continue;}
    try{
      const q=b.qualityReport;
      if(!q||q.totalPuzzles!==b.puzzleCount||q.validPuzzles!==b.puzzleCount||q.verifiedSolutions!==b.puzzleCount||q.duplicates!==0)throw new Error("Stored quality report does not match validated book count");
      const pdf=await PDFGenerator.generateBookPDF(b.id,{pageSize:"A4",includeSolutions:true,solutionPlacement:"back"},b.userId);
      const actualPages=(pdf.buffer.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length;
      if(pdf.buffer.subarray(0,5).toString()!=="%PDF-"||!pdf.buffer.subarray(-1024).includes(Buffer.from("%%EOF"))||actualPages!==pdf.pageCount||pdf.pageCount<b.puzzleCount+2)throw new Error("PDF structure or page count invalid");
      passed++;puzzles+=b.puzzleCount;pages+=pdf.pageCount;
      console.log(JSON.stringify({bookId:b.id,status:"PASS",puzzles:b.puzzleCount,pages:pdf.pageCount,bytes:pdf.buffer.length}));
    }catch(error){
      failed++;
      const safe=["Stored quality report does not match validated book count","PDF structure or page count invalid"];
      const message=error instanceof Error&&safe.includes(error.message)?error.message:"PDF generation or integrity verification failed ["+safeErrorCode(error)+"]";
      console.error(JSON.stringify({bookId:b.id,status:"FAIL",message}));
    }
  }
  console.log(JSON.stringify({books:books.length,passed,failed,rightsBlocked,puzzles,pages,mode:"read-only A4 PDF with solutions"}));
  if(failed)process.exitCode=1;
}
main().catch(error=>{console.error("Recovery verification unavailable ["+safeErrorCode(error)+"]");process.exitCode=1;}).finally(()=>prisma.$disconnect());
