import {readMixed,mixSchedule,mixedSlot,mixedSlotValid,mixedIntegrity,missingMixedSlots} from "@/lib/mixed-book";
import {generateOdd,type OddSettings} from "@/lib/engines/odd-one-out";
import {generateMirror,type MirrorSettings,type MirrorGeometry} from "@/lib/engines/mirror-drawing";
import {studioMetadata,mergeStudio} from "@/lib/project-contract";
import {engineFor} from "@/lib/engines/registry";
import {generateNonogram,type NonogramSettings} from "@/lib/engines/nonogram";
import {generateKakuro,type KakuroSettings} from "@/lib/engines/kakuro";
import {generateSudoku,type SudokuSettings} from "@/lib/engines/sudoku";
import {generateCrossword,type CrosswordSettings} from "@/lib/engines/crossword";
import {generateSecretCode,type SecretCodeSettings} from "@/lib/engines/secret-code";
import {generateScramble,type ScrambleSettings} from "@/lib/engines/word-scramble";
import {generateMaze,type MazeSettings} from "@/lib/engines/maze";
import {generateWordSearch,subSeed,type WordSearchSettings,type Entry} from "@/lib/engines/word-search";
import { ownsGeneration } from "./job-lifecycle";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { withOwnedBookLock } from "@/modules/book/book-lock";
import { isCompleteBook, validatePuzzleContent, puzzleContentIdentity } from "@/lib/book-integrity";
import { WordSelectionService } from "@/modules/theme/word-selection.service";
import { GridGenerator } from "@/modules/puzzle/grid-generator";
import { WordPlacer } from "@/modules/puzzle/word-placer";
import { PuzzleValidator } from "@/modules/puzzle/puzzle-validator";
import { SolutionGenerator } from "@/modules/puzzle/solution-generator";
import { DifficultyScorer } from "@/modules/puzzle";
import { QualityReportService } from "@/modules/quality";
import { type Prisma, type Book } from "@prisma/client";

export interface GenerationResult {
  bookId: string; totalPuzzles: number; generatedPuzzles: number; failedPuzzles: number;
  totalAttempts: number; errors: string[]; warnings: string[]; regeneratedPuzzles: number;
}

function settings(book: Book) {
  const raw = (book.generationSettings && typeof book.generationSettings === "object" && !Array.isArray(book.generationSettings) ? book.generationSettings : {}) as Record<string, unknown>;
  const difficulty = (book.difficultyLevel || "Medium").toLowerCase();
  const level = difficulty === "easy" ? "easy" : difficulty === "hard" || difficulty === "expert" ? "hard" : "medium";
  const number = (key:string, fallback:number, min:number,max:number) => typeof raw[key] === "number" && Number.isInteger(raw[key]) ? Math.min(max,Math.max(min,raw[key] as number)) : fallback;
  const size = number("gridSize",level==="easy"?10:level==="hard"?15:12,5,25);
  const min = number("minWordLength",3,2,size);
  return { level:level as "easy"|"medium"|"hard", size, count:number("wordsPerPuzzle",12,3,30), min, max:number("maxWordLength",size,min,size),
    allowReverse: raw.allowReverse !== false, directions:number("directions",8,2,8),
    overlap: (raw.overlap==="low"||raw.overlap==="high"?raw.overlap:"medium") as "low"|"medium"|"high",
    vocabularyLevel:(raw.vocabularyLevel==="simple"||raw.vocabularyLevel==="intermediate"||raw.vocabularyLevel==="advanced"?raw.vocabularyLevel:"common") as "simple"|"common"|"intermediate"|"advanced"};
}

function hashGrid(data: unknown): string {
  const p=data as {grid?:unknown}|null;
  return createHash("sha256").update(puzzleContentIdentity(data)).digest("hex");
}

function createSingleCandidate(book: Book, seen: Set<string>,slot=0,attempt=0) {
 const engine=studioMetadata(book.generationSettings).engine as {type?:"word-search"|"maze"|"word-scramble"|"crossword"|"secret-code"|"sudoku"|"kakuro"|"nonogram"|"mirror-drawing"|"odd-one-out";version:number;seed:number;settings:WordSearchSettings|MazeSettings|ScrambleSettings|CrosswordSettings|SecretCodeSettings|SudokuSettings|KakuroSettings|NonogramSettings|MirrorSettings|OddSettings;visual?:{geometry:MirrorGeometry};snapshot?:{entries:Entry[]}}|undefined;
 if(engine?.version===1&&engine.type==="crossword"){try{const candidate=generateCrossword(engine.settings as CrosswordSettings,engine.snapshot!.entries,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
 if(engine?.version===1&&engine.type==="secret-code"){try{const candidate=generateSecretCode(engine.settings as SecretCodeSettings,engine.snapshot!.entries,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
 if(engine?.version===1&&engine.type==="odd-one-out"){try{const candidate=generateOdd(engine.settings as OddSettings,null,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
 if(engine?.version===1&&engine.type==="mirror-drawing"){try{const candidate=generateMirror(engine.settings as MirrorSettings,engine.visual?.geometry??null,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
 if(engine?.version===1&&engine.type==="nonogram"){try{const candidate=generateNonogram(engine.settings as NonogramSettings,null,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
 if(engine?.version===1&&engine.type==="kakuro"){try{const candidate=generateKakuro(engine.settings as KakuroSettings,null,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
 if(engine?.version===1&&engine.type==="sudoku"){try{const candidate=generateSudoku(engine.settings as SudokuSettings,null,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
 if(engine?.version===1&&engine.type==="word-scramble"){try{const candidate=generateScramble(engine.settings as ScrambleSettings,engine.snapshot!.entries,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
 if(engine?.version===1&&engine.type==="maze"){try{const candidate=generateMaze(engine.settings as MazeSettings,null,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
 if(engine?.version===1){try{const candidate=generateWordSearch(engine.settings as WordSearchSettings,engine.snapshot!.entries,subSeed(engine.seed,slot,attempt));const fingerprint=hashGrid(candidate.data);return seen.has(fingerprint)?null:{...candidate,fingerprint};}catch{return null;}}
  const config = settings(book);
  const words = [...new Set(WordSelectionService.selectWords({theme:book.theme,count:config.count,difficulty:config.level,minWordLength:config.min,maxWordLength:config.max}).words)]
    .filter(word=>/^[A-Z]{2,25}$/.test(word));
  if (words.length !== config.count) throw new Error("Not enough eligible words for the selected theme and settings");
  const placement = WordPlacer.placeWords(GridGenerator.createEmptyGrid(config.size,config.size),words,{maxAttempts:10,allowBackwards:config.allowReverse,maxDirections:config.directions});
  if (placement.failedWords.length) return null;
  const validation = PuzzleValidator.validatePuzzle(placement.grid,words,placement.placedWords);
  if (!validation.valid) return null;
  const solution = SolutionGenerator.generateSolution(placement.grid,placement.placedWords);
  if (!SolutionGenerator.verifySolution(solution,placement.grid,words).valid) return null;
  const data = {grid:placement.grid,words,placedWords:placement.placedWords,size:config.size};
  const answer = {grid:solution.grid,words:solution.words};
  if (validatePuzzleContent(data,answer).length) return null;
  const fingerprint=hashGrid(data);
  if(seen.has(fingerprint))return null;
  const difficultyScore=DifficultyScorer.calculateScore({gridSize:config.size,wordCount:words.length,minWordLength:Math.min(...words.map(w=>w.length)),maxWordLength:Math.max(...words.map(w=>w.length)),directions:new Set(placement.placedWords.map(w=>w.direction.name)).size,allowReverse:placement.placedWords.some(w=>w.direction.dr<0||w.direction.dc<0),overlap:config.overlap,vocabularyLevel:config.vocabularyLevel});
  return {data,answer,fingerprint,qualityScore:validation.score,difficultyScore};
}
function createCandidate(book:Book,seen:Set<string>,slot=0,attempt=0){
 const mix=readMixed(studioMetadata(book.generationSettings).engine);
 if(!mix)return createSingleCandidate(book,seen,slot,attempt);
 const section=mix.sections[mixSchedule(mix)[slot]];
 if(!section)return null;
 const candidate=createSingleCandidate({...book,generationSettings:mergeStudio(book.generationSettings,{engine:section.recipe}) as Prisma.JsonValue},seen,slot,attempt);
 return candidate?{...candidate,data:{...candidate.data,_studioMixSlot:slot}}:null;
}
function replacementSlot(book:Book,target:{position:number;puzzleVersion:{data:unknown}}){
 const mix=readMixed(studioMetadata(book.generationSettings).engine);
 if(!mix)return target.position;
 if(!mixedSlotValid(mix,target.puzzleVersion.data))throw Error("Invalid mixed slot; original preserved");
 return mixedSlot(target.puzzleVersion.data)!;
}
type Candidate=NonNullable<ReturnType<typeof createCandidate>>;

async function persistCandidate(tx:Prisma.TransactionClient,candidate:Candidate,active:boolean){
 const data=candidate.data as unknown as Prisma.InputJsonValue;
  const puzzle=await tx.puzzle.create({data:{type:(candidate.data as {engine?:string}).engine==="odd-one-out"?"oddoneout":(candidate.data as {engine?:string}).engine==="mirror-drawing"?"mirrordrawing":(candidate.data as {engine?:string}).engine==="nonogram"?"nonogram":(candidate.data as {engine?:string}).engine==="kakuro"?"kakuro":(candidate.data as {engine?:string}).engine==="sudoku"?"sudoku":(candidate.data as {engine?:string}).engine==="maze"?"maze":(candidate.data as {engine?:string}).engine==="word-scramble"?"wordscramble":(candidate.data as {engine?:string}).engine==="crossword"?"crossword":(candidate.data as {engine?:string}).engine==="secret-code"?"secretcode":"wordsearch",data,difficulty:candidate.difficultyScore.label.toLowerCase(),difficultyScore:candidate.difficultyScore.score,difficultyLabel:candidate.difficultyScore.label,qualityMetrics:candidate.difficultyScore.breakdown,qualityScore:candidate.qualityScore,fingerprint:candidate.fingerprint,validationStatus:"valid"}});
  const version=await tx.puzzleVersion.create({data:{puzzleId:puzzle.id,versionNumber:1,data:{...candidate.data,_studioAnswer:candidate.answer} as unknown as Prisma.InputJsonValue,isActive:active}});
 return {puzzle,version};
}

async function saveCandidate(tx:Prisma.TransactionClient,bookId:string,candidate:Candidate,position:number,replaceId?:string) {
  const answer=candidate.answer as unknown as Prisma.InputJsonValue;
  const {puzzle,version}=await persistCandidate(tx,candidate,true);
  const link=replaceId
    ? await tx.bookPuzzle.update({where:{id:replaceId},data:{puzzleId:puzzle.id,puzzleVersionId:version.id}})
    : await tx.bookPuzzle.create({data:{bookId,puzzleId:puzzle.id,puzzleVersionId:version.id,position,displayNumber:position+1}});
  await tx.solution.upsert({where:{bookPuzzleId:link.id},create:{bookPuzzleId:link.id,data:answer,validatedAt:new Date(),isValid:true},update:{data:answer,validatedAt:new Date(),isValid:true}});
  return link;
}

async function assess(tx:Prisma.TransactionClient,bookId:string){
  const links=await tx.bookPuzzle.findMany({where:{bookId},include:{puzzle:true,puzzleVersion:true,solution:true}});
  const invalid=links.filter(link=>(link.puzzle.type!=="oddoneout"&&link.puzzle.type!=="mirrordrawing"&&link.puzzle.type!=="nonogram"&&link.puzzle.type!=="kakuro"&&link.puzzle.type!=="sudoku"&&link.puzzle.type!=="wordsearch"&&link.puzzle.type!=="maze"&&link.puzzle.type!=="wordscramble"&&link.puzzle.type!=="crossword"&&link.puzzle.type!=="secretcode")||link.puzzleVersion.puzzleId!==link.puzzleId||link.solution?.isValid===false||validatePuzzleContent(link.puzzleVersion.data,link.solution?.data).length>0).length;
  const unique=new Set(links.map(link=>hashGrid(link.puzzleVersion.data))).size;
  const book=await tx.book.findUniqueOrThrow({where:{id:bookId},select:{generationSettings:true}}),mix=readMixed(studioMetadata(book.generationSettings).engine);
  const mixedInvalid=mix?mixedIntegrity(mix,links.map(l=>l.puzzleVersion.data)):0;
  const mean=links.length?links.reduce((sum,link)=>sum+Number(link.puzzle.qualityScore??0),0)/links.length:0;
  return {count:links.length,invalid:invalid+(links.length-unique)+mixedInvalid,mean};
}

export class GenerationService {
  static async generateBook(bookId:string,userId:string,jobId?:string):Promise<GenerationResult> {
    const result:GenerationResult={bookId,totalPuzzles:0,generatedPuzzles:0,failedPuzzles:0,totalAttempts:0,errors:[],warnings:[],regeneratedPuzzles:0};
    const book=await withOwnedBookLock(bookId,userId,async tx=>{
      const current=await tx.book.findUniqueOrThrow({where:{id:bookId}});
      if(!await ownsGeneration(tx,bookId,jobId))return {...current,status:"inactive"};
      if(jobId)await tx.generationJob.update({where:{id:jobId},data:{status:"running",startedAt:new Date(),error:null}});
      return tx.book.update({where:{id:bookId},data:{status:"generating"}});
    });
    result.totalPuzzles=book.puzzleCount;
    const initial=await prisma.bookPuzzle.findMany({where:{bookId},include:{puzzleVersion:true}});
    result.generatedPuzzles=initial.length;
    if(book.status!=="generating"||jobId&&!await prisma.generationJob.findFirst({where:{id:jobId,bookId,status:"running"}}))return result;
    const seen=new Set(initial.map(p=>hashGrid(p.puzzleVersion.data)));
    const mix=readMixed(studioMetadata(book.generationSettings).engine);
    const slots=mix?missingMixedSlots(mix,initial.map(p=>p.puzzleVersion.data)):Array.from({length:Math.max(0,book.puzzleCount-initial.length)},(_,i)=>initial.length+i);
    for(const i of slots){
      let added=false, stopped=false;
      let rejected=0;
      for(let attempt=0;attempt<12;attempt++){
        result.totalAttempts++;
        const candidate=createCandidate(book,seen,i,attempt);
        if(!candidate){result.regeneratedPuzzles++;rejected++;continue;}
        if(!studioMetadata(book.generationSettings).engine&&!DifficultyScorer.meetsTarget(candidate.difficultyScore.score,book.difficultyLevel||"Medium")&&attempt<11){result.regeneratedPuzzles++;rejected++;continue;}
        const saved=await withOwnedBookLock(bookId,userId,async tx=>{
          const current=await tx.book.findUniqueOrThrow({where:{id:bookId}});
          if(current.status!=="generating"||!await ownsGeneration(tx,bookId,jobId))return "stopped";
          const links=await tx.bookPuzzle.findMany({where:{bookId},include:{puzzleVersion:true},orderBy:{position:"desc"}});
          if(links.length>=current.puzzleCount)return "full";
          if(links.some(link=>hashGrid(link.puzzleVersion.data)===candidate.fingerprint))return "duplicate";
          if(mix&&(!mixedSlotValid(mix,candidate.data)||links.some(link=>mixedSlot(link.puzzleVersion.data)===i)))return "stopped";
          const link=await saveCandidate(tx,bookId,candidate,links.length?links[0].position+1:0);
          if(jobId){await tx.generationJob.update({where:{id:jobId},data:{generatedCount:links.length+1,validCount:links.length+1,rejectedCount:{increment:rejected}}});await tx.generationAttempt.create({data:{generationJobId:jobId,puzzleId:link.puzzleId,attemptNumber:attempt+1,status:"accepted",error:rejected?rejected+" earlier attempts rejected":null}});}
          await tx.book.update({where:{id:bookId},data:{updatedAt:new Date()}});
          return "saved";
        });
        if(saved==="stopped"||saved==="full"){stopped=true;break;}
        if(saved==="duplicate"){seen.add(candidate.fingerprint);rejected++;continue;}
        seen.add(candidate.fingerprint);
        if((candidate.data as {engine?:string}).engine!=="maze"&&!(["odd-one-out","mirror-drawing","nonogram","kakuro","sudoku","word-scramble","crossword","secret-code"].includes((candidate.data as {engine?:string}).engine??""))&&!DifficultyScorer.meetsTarget(candidate.difficultyScore.score,book.difficultyLevel||"Medium"))result.warnings.push("Generated puzzle has a verified solution but differs from the requested difficulty score");
        added=true;break;
      }
      if(stopped)break;
      if(!added){result.errors.push("Could not generate a unique valid puzzle after 12 attempts at slot "+(i+1));if(jobId)await withOwnedBookLock(bookId,userId,async tx=>{if(await ownsGeneration(tx,bookId,jobId)){await tx.generationJob.update({where:{id:jobId},data:{rejectedCount:{increment:rejected}}});await tx.generationAttempt.create({data:{generationJobId:jobId,attemptNumber:12,status:"rejected",error:"No unique valid puzzle found within attempt limit"}});}}); if(mix)break; }
    }
    await withOwnedBookLock(bookId,userId,async tx=>{
      const current=await tx.book.findUniqueOrThrow({where:{id:bookId}});
      const state=await assess(tx,bookId);
      result.generatedPuzzles=state.count;
      result.failedPuzzles=Math.max(Math.abs(current.puzzleCount-state.count),state.invalid);
      if(current.status!=="generating"||!await ownsGeneration(tx,bookId,jobId))return;
      const ready=isCompleteBook(current.puzzleCount,state.count,state.invalid);
      if(jobId&&ready)await tx.generationJob.update({where:{id:jobId},data:{status:"completed",generatedCount:state.count,validCount:state.count,completedAt:new Date(),error:null}});
      await tx.book.update({where:{id:bookId},data:{status:ready?"ready":jobId?"generating":"failed",qualityScore:Math.round(state.mean*Math.min(1,state.count/Math.max(1,current.puzzleCount)))}});
    });
    try {if(!jobId||(await prisma.generationJob.findUnique({where:{id:jobId},select:{status:true}}))?.status==="completed")await QualityReportService.generateReport(bookId);}catch{console.warn("[Generation] Quality report unavailable; book data preserved");}
    return result;
  }

  static async prepareReplacement(bookId:string,linkId:string,userId:string,revision:string){
    const book=await prisma.book.findFirst({where:{id:bookId,userId}});
    if(!book||book.updatedAt.toISOString()!==revision)throw new Error("Project changed; refresh");
    if(!["ready","exported","failed","canceled"].includes(book.status))throw new Error("Project is not editable");
    const links=await prisma.bookPuzzle.findMany({where:{bookId},include:{puzzleVersion:true}});
    const target=links.find(link=>link.id===linkId);
    if(!target)throw new Error("Puzzle unavailable");
    const seen=new Set(links.map(link=>hashGrid(link.puzzleVersion.data)));
    let candidate:Candidate|null=null;
    for(let i=0;i<12&&!candidate;i++)candidate=createCandidate(book,seen,replacementSlot(book,target),i+100);
    if(!candidate)throw new Error("No valid replacement found; original preserved");
    const replacement=candidate;
    return withOwnedBookLock(bookId,userId,async tx=>{
      const current=await tx.book.findUniqueOrThrow({where:{id:bookId}});
      if(current.updatedAt.toISOString()!==revision||!["ready","exported","failed","canceled"].includes(current.status))throw new Error("Project changed; refresh");
      const link=await tx.bookPuzzle.findFirst({where:{id:linkId,bookId,puzzleVersionId:target.puzzleVersionId}});
      if(!link)throw new Error("Puzzle changed; refresh");
      const prefix="studio:"+linkId+":";
      await tx.regenerationRequest.updateMany({where:{bookId,reason:{startsWith:prefix},status:"candidate"},data:{status:"discarded",processedAt:new Date()}});
      const {puzzle,version}=await persistCandidate(tx,replacement,false);
      const request=await tx.regenerationRequest.create({data:{bookId,puzzleId:link.puzzleId,newPuzzleId:puzzle.id,reason:prefix+link.puzzleVersionId,status:"candidate"}});
      return {id:request.id,versionId:version.id,data:replacement.data,answer:replacement.answer};
    });
  }

  static async regeneratePuzzle(bookId:string,puzzleId:string,userId:string) {
    const book=await prisma.book.findFirst({where:{id:bookId,userId}});
    if(!book)throw new Error("Book not found or unauthorized");
    const links=await prisma.bookPuzzle.findMany({where:{bookId},include:{puzzleVersion:true}});
    const target=links.find(link=>link.puzzleId===puzzleId||link.id===puzzleId);
    if(!target)throw new Error("Puzzle not found in this book");
    const seen=new Set(links.map(link=>hashGrid(link.puzzleVersion.data)));
    let candidate:Candidate|null=null;
    for(let i=0;i<12&&!candidate;i++)candidate=createCandidate(book,seen,replacementSlot(book,target),i+100);
    if(!candidate)throw new Error("Could not produce a unique valid replacement puzzle");
    const replacement=candidate;
    const updated=await withOwnedBookLock(bookId,userId,async tx=>{
      const current=await tx.book.findUniqueOrThrow({where:{id:bookId}});
      if(["generating","pending","cancel-requested","archived","exporting"].includes(current.status))throw new Error("Wait until book generation finishes");
      const link=await tx.bookPuzzle.findFirst({where:{id:target.id,bookId,puzzleId:target.puzzleId,puzzleVersionId:target.puzzleVersionId}});
      if(!link)throw new Error("Puzzle changed; refresh before retrying");
      const others=await tx.bookPuzzle.findMany({where:{bookId},include:{puzzleVersion:true}});
      if(others.some(p=>hashGrid(p.puzzleVersion.data)===replacement.fingerprint))throw new Error("Replacement is not unique; retry");
      const newLink=await saveCandidate(tx,bookId,replacement,link.position,link.id);
      await tx.regenerationRequest.create({data:{bookId,puzzleId:target.puzzleId,reason:"studio:"+link.id+":"+link.puzzleVersionId,status:"completed",processedAt:new Date(),newPuzzleId:newLink.puzzleId}});
      const state=await assess(tx,bookId);
      await tx.book.update({where:{id:bookId},data:{status:isCompleteBook(current.puzzleCount,state.count,state.invalid)?"ready":"failed",qualityScore:Math.round(state.mean)}});
      return tx.bookPuzzle.findUniqueOrThrow({where:{id:newLink.id},include:{puzzle:true,puzzleVersion:true,solution:true}});
    });
    try{await QualityReportService.generateReport(bookId);}catch{console.warn("[Generation] Quality report unavailable");}
    return updated;
  }
}
