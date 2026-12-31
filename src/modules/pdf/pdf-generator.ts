import {studioMetadata} from "@/lib/project-contract";
import {isCompleteBook,validateWordSearch} from "@/lib/book-integrity";
import {retryDatabaseRead} from "@/lib/read-retry";
import {prisma} from "@/lib/prisma";
import {classic,type BookPresentation} from "@/lib/composer-contract";
import {compose,renderPlan,type SourceBook} from "./composer";
import {ExportIntegrityError} from "./export-options";

export interface PDFOptions {
  pageSize?:"A4"|"Letter";includeSolutions?:boolean;solutionPlacement?:"back"|"after";
  fontSize?:number;fontName?:string;
  margins?:{top:number;bottom:number;left:number;right:number};
  presentation?:BookPresentation;
}
export interface PDFResult {buffer:Buffer;pageCount:number}

/** Legacy book endpoint uses the same measured renderer as the page composer. */
export class PDFGenerator {
 static async generateBookPDF(bookId:string,options:PDFOptions={},ownerId?:string):Promise<PDFResult>{
  const book=await retryDatabaseRead(()=>prisma.book.findUnique({
   where:{id:bookId,...(ownerId?{userId:ownerId}:{})},
   include:{bookPuzzles:{include:{puzzle:true,puzzleVersion:true,solution:true},orderBy:{position:"asc"}}}
  }));
  if(!book)throw new ExportIntegrityError("Book not found");
  const meta=studioMetadata(book.generationSettings),recipe=meta.engine as {type?:string}|undefined;
  if((recipe?.type&&recipe.type!=="word-search")||book.bookPuzzles.some(p=>p.puzzle.type!=="wordsearch"))
   throw new ExportIntegrityError("Use the measured page composer for this puzzle type or mixed book.");
  if(meta.rightsApproved===false)throw new ExportIntegrityError("Resource rights review required before export");
  if(!["ready","exported"].includes(book.status))throw new ExportIntegrityError("Book is not ready for export");
  if(!isCompleteBook(book.puzzleCount,book.bookPuzzles.length,0))throw new ExportIntegrityError("Puzzle count mismatch. Review the book before exporting.");
  const grids=new Set<string>();
  for(const p of book.bookPuzzles){
   const errors=validateWordSearch(p.puzzleVersion.data,p.solution?.data);
   if(p.puzzleVersion.puzzleId!==p.puzzleId||p.solution?.isValid===false||errors.length)
    throw new ExportIntegrityError("Puzzle #"+p.displayNumber+" has invalid content or solution.");
   const key=JSON.stringify((p.puzzleVersion.data as {grid?:unknown})?.grid);
   if(grids.has(key))throw new ExportIntegrityError("Duplicate puzzle grid.");
   grids.add(key);
  }
  const source:SourceBook={title:book.title,theme:book.theme,revision:book.updatedAt.toISOString(),count:book.puzzleCount,
   status:book.status,rights:true,slots:book.bookPuzzles.map((p,i)=>({
    id:p.id,puzzleId:p.puzzleId,versionId:p.puzzleVersionId,versionPuzzleId:p.puzzleVersion.puzzleId,
    number:i+1,data:p.puzzleVersion.data,answer:p.solution?.data,valid:true,type:"wordsearch",
    difficulty:p.puzzle.difficulty??undefined,qualityScore:p.puzzle.qualityScore===null?undefined:Number(p.puzzle.qualityScore)
   }))};
  const margin=options.margins?Math.max(...Object.values(options.margins)):36;
  if(!Number.isFinite(margin)||margin<18||margin>144)throw new ExportIntegrityError("Margins must be between 18 and 144 points.");
  const body=options.fontSize??12;
  if(body<10||body>18)throw new ExportIntegrityError("Body text must be between 10 and 18 points.");
  const plan=compose(source,{...classic,size:options.pageSize??"A4",margin,body,
   answers:options.includeSolutions===false?"none":options.solutionPlacement??"back",
   ...(options.presentation?{presentation:options.presentation}:{})});
  if(plan.errors.length)throw new ExportIntegrityError(plan.errors.join(" "));
  const buffer=await renderPlan(plan);
  return {buffer,pageCount:plan.pages.length};
 }
}
