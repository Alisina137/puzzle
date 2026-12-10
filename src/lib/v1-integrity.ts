import {validatePuzzleContent,puzzleContentIdentity} from "./book-integrity";
import {readMixed,mixedSlot,mixedSlotValid,mixSchedule} from "./mixed-book";
import {studioMetadata} from "./project-contract";
export type IntegritySlot={id:string;puzzleId:string;displayNumber?:number;position?:number;puzzleVersion:{puzzleId:string;data:unknown};solution?:{data:unknown;isValid:boolean|null}|null};
export function inspectBookIntegrity(book:{puzzleCount:number;status:string;generationSettings:unknown;bookPuzzles:IntegritySlot[]}){
 const rows=book.bookPuzzles,seen=new Set<string>(),mixSlots=new Set<number>();let duplicates=0,invalid=0,mixedInvalid=0,recipeInvalid=false;
 let mix:ReturnType<typeof readMixed>=null;try{mix=readMixed(studioMetadata(book.generationSettings).engine)}catch{recipeInvalid=true;}
 if(mix&&mixSchedule(mix).length!==book.puzzleCount)recipeInvalid=true;
 const details=rows.map((row,i)=>{const issues:string[]=[];try{issues.push(...validatePuzzleContent(row.puzzleVersion.data,row.solution?.data))}catch{issues.push("Malformed puzzle or answer");}
 if(row.puzzleId!==row.puzzleVersion.puzzleId)issues.push("Puzzle version mismatch");if(!row.solution||row.solution.isValid===false)issues.push("Solution missing or flagged invalid");
 if(row.position!==undefined&&row.position!==i||row.displayNumber!==undefined&&row.displayNumber!==i+1)issues.push("Invalid puzzle numbering or position");
 let key:string;try{key=puzzleContentIdentity(row.puzzleVersion.data)}catch{key="invalid:"+row.id;issues.push("Invalid puzzle identity");}
 if(seen.has(key)){duplicates++;issues.push("Duplicate puzzle detected")}seen.add(key);
 if(mix){const n=mixedSlot(row.puzzleVersion.data);if(n===null||!mixedSlotValid(mix,row.puzzleVersion.data)||mixSlots.has(n)){mixedInvalid++;issues.push("Invalid or duplicate mixed slot")}else mixSlots.add(n);}
 if(issues.length)invalid++;return {id:row.id,puzzleId:row.puzzleId,issues};});
 const status=book.status==="archived"?String(studioMetadata(book.generationSettings).previousStatus??"archived"):book.status;
 const incomplete=rows.length<book.puzzleCount&&["draft","pending","generating","failed","canceled","cancel-requested"].includes(status);
 const countMismatch=rows.length!==book.puzzleCount&&!incomplete;
 return {actual:rows.length,expected:book.puzzleCount,invalid,duplicates,mixedInvalid,recipeInvalid,incomplete,countMismatch,details,valid:!invalid&&!countMismatch&&!recipeInvalid};
}
export function difficultyConsistency(groups:Map<string,number[]>):number{let weighted=0,count=0;for(const scores of groups.values()){if(!scores.length)continue;const mean=scores.reduce((a,b)=>a+b,0)/scores.length,variance=scores.reduce((a,b)=>a+(b-mean)**2,0)/scores.length;weighted+=Math.max(0,100-Math.sqrt(variance)*2)*scores.length;count+=scores.length;}return count?weighted/count:0;}
export function difficultyGroup(data:unknown,mixed:boolean):string{if(!mixed)return "book";const p=data as {engine?:string;settings?:{difficulty?:string}}|null;return String(p?.engine??"legacy")+":"+String(p?.settings?.difficulty??"preset");}
