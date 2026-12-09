import {z} from "zod";
import {seeded,type Entry} from "./word-search";

export const crosswordSettingsSchema=z.object({
 size:z.number().int().min(9).max(21),
 count:z.number().int().min(4).max(12),
 minLength:z.number().int().min(3).max(12),
 maxLength:z.number().int().min(3).max(15),
 clueStyle:z.enum(["anagram","initial"]).default("anagram"),
}).strict().refine(s=>s.minLength<=s.maxLength&&s.maxLength<=s.size-2,"Invalid word length bounds for grid");
export type CrosswordSettings=z.infer<typeof crosswordSettingsSchema>;
export type CrosswordEntry={number:number;word:string;direction:"across"|"down";row:number;col:number;clue:string};
export type CrosswordPayload={engine:"crossword";version:1;seed:number;settings:CrosswordSettings;grid:(string|null)[][];entries:CrosswordEntry[]};
export type CrosswordAnswer={grid:(string|null)[][];words:{number:number;direction:"across"|"down";word:string}[]};
const alphabet=/^[A-Z]{3,15}$/;
export function crosswordPreset(level:string):CrosswordSettings{
 return level==="Easy"?{size:11,count:4,minLength:3,maxLength:7,clueStyle:"anagram"}:
 level==="Hard"?{size:19,count:9,minLength:4,maxLength:12,clueStyle:"anagram"}:
 level==="Expert"?{size:21,count:12,minLength:5,maxLength:15,clueStyle:"anagram"}:
 {size:15,count:6,minLength:3,maxLength:10,clueStyle:"anagram"};
}
function shuffle<T>(values:T[],random:()=>number){const a=[...values];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function clueFor(word:string,style:CrosswordSettings["clueStyle"],seed:number,index:number){
 if(style==="initial")return "Starts with "+word[0]+" · "+word.length+" letters";
 const rng=seeded((seed^Math.imul(index+1,0x9e3779b1))|0);
 let chars=shuffle([...word],rng).join("");
 if(chars===word){const j=[...word].findIndex(c=>c!==word[0]);if(j>=0){const a=[...word];[a[0],a[j]]=[a[j],a[0]];chars=a.join("");}}
 return "Unscramble: "+chars;
}
const occupied=(grid:(string|null)[][],r:number,c:number)=>r>=0&&c>=0&&r<grid.length&&c<grid.length&&grid[r][c]!==null;
function canPlace(grid:(string|null)[][],word:string,r:number,c:number,dir:"across"|"down",requireCross:boolean){
 const n=grid.length,dr=dir==="down"?1:0,dc=dir==="across"?1:0;
 const endR=r+(word.length-1)*dr,endC=c+(word.length-1)*dc;
 if(r<0||c<0||endR>=n||endC>=n||occupied(grid,r-dr,c-dc)||occupied(grid,endR+dr,endC+dc))return -1;
 let crosses=0;
 for(let i=0;i<word.length;i++){const rr=r+i*dr,cc=c+i*dc,ch=grid[rr][cc];
  if(ch!==null){if(ch!==word[i])return -1;crosses++;}
  else if(dir==="across"&&(occupied(grid,rr-1,cc)||occupied(grid,rr+1,cc)))return -1;
  else if(dir==="down"&&(occupied(grid,rr,cc-1)||occupied(grid,rr,cc+1)))return -1;
 }
 return requireCross&&crosses===0?-1:crosses;
}
function signature(grid:(string|null)[][]){return grid.map(r=>r.map(c=>c??"#").join("")).join("/");}
export function validateCrossword(data:CrosswordPayload,answer:CrosswordAnswer):string[]{
 if(data?.engine!=="crossword"||data.version!==1||(!Number.isInteger(data.seed)||data.seed< -2147483648||data.seed>2147483647)||!crosswordSettingsSchema.safeParse(data.settings).success)return ["Invalid crossword contract"];
 const s=data.settings,errors:string[]=[];
 if(!Array.isArray(data.grid)||data.grid.length!==s.size||data.grid.some(row=>!Array.isArray(row)||row.length!==s.size||row.some(c=>c!==null&&(typeof c!=="string"||!/^[A-Z]$/.test(c)))))return ["Invalid crossword grid"];
 if(!Array.isArray(data.entries)||data.entries.length!==s.count||!Array.isArray(answer?.words)||answer.words.length!==s.count||JSON.stringify(answer.grid)!==JSON.stringify(data.grid))return ["Incorrect crossword answer or entry count"];
 if(data.entries.some(e=>!e||typeof e!=="object"||!Number.isInteger(e.row)||!Number.isInteger(e.col)||typeof e.word!=="string"||typeof e.direction!=="string")||answer.words.some(e=>!e||typeof e!=="object"))return ["Malformed crossword entry or answer"];
 const rebuilt=Array.from({length:s.size},()=>Array<string|null>(s.size).fill(null));
 const numbers=new Set<string>(),tokens=new Set<string>();
 const starts=new Map<string,number>();let nextNumber=1;
 const ordered=[...data.entries].sort((a,b)=>a.row-b.row||a.col-b.col||(a.direction==="across"?-1:1)-(b.direction==="across"?-1:1));
 for(const e of ordered){if(!e||!Number.isInteger(e.row)||!Number.isInteger(e.col))continue;const key=e.row+":"+e.col;if(!starts.has(key))starts.set(key,nextNumber++);if(e.number!==starts.get(key))errors.push("Incorrect crossword clue numbering");}
 for(let i=0;i<data.entries.length;i++){
  const e=data.entries[i],a=answer.words[i];
  if(!e||!a||!Number.isInteger(e.row)||!Number.isInteger(e.col)||!Number.isInteger(e.number)||!["across","down"].includes(e.direction)||!alphabet.test(e.word)||e.word.length<s.minLength||e.word.length>s.maxLength||a.word!==e.word||a.number!==e.number||a.direction!==e.direction){errors.push("Invalid crossword answer or entry");continue;}
  const key=e.row+":"+e.col+":"+e.direction;
  if(numbers.has(key)||tokens.has(e.word))errors.push("Duplicate entry");numbers.add(key);tokens.add(e.word);
  if(e.row<0||e.col<0||e.row+(e.direction==="down"?e.word.length:1)>s.size||e.col+(e.direction==="across"?e.word.length:1)>s.size){errors.push("Crossword entry out of range");continue;}
  if(e.clue!==clueFor(e.word,s.clueStyle,data.seed,i))errors.push("Clue mismatch");
  const dr=e.direction==="down"?1:0,dc=e.direction==="across"?1:0;
  for(let k=0;k<e.word.length;k++){const r=e.row+k*dr,c=e.col+k*dc,ch=e.word[k];if(rebuilt[r][c]!==null&&rebuilt[r][c]!==ch)errors.push("Crossing letter mismatch");rebuilt[r][c]=ch;}
 }
 if(signature(rebuilt)!==signature(data.grid))errors.push("Grid does not match entries");
 // Every intended slot must have closed ends and no unintended neighboring letter corridors.
 for(const e of data.entries){if(!e||!Number.isInteger(e.row)||!Number.isInteger(e.col)||!alphabet.test(e.word))continue;
  const dr=e.direction==="down"?1:0,dc=e.direction==="across"?1:0;
  if(occupied(data.grid,e.row-dr,e.col-dc)||occupied(data.grid,e.row+e.word.length*dr,e.col+e.word.length*dc))errors.push("Crossword word runs into adjacent letters");
  for(let k=0;k<e.word.length;k++){const r=e.row+k*dr,c=e.col+k*dc;if(data.grid[r]?.[c]!==e.word[k]){errors.push("Broken crossword entry");break;}}
 }
 const cells=new Set<string>();for(let r=0;r<s.size;r++)for(let c=0;c<s.size;c++)if(data.grid[r][c]!==null)cells.add(r+":"+c);
 if(!cells.size)return ["Empty crossword"];
 const queue=[...cells].slice(0,1),seen=new Set(queue);
 for(let head=0;head<queue.length;head++){const [r,c]=queue[head].split(":").map(Number);for(const [nr,nc] of [[r-1,c],[r+1,c],[r,c-1],[r,c+1]]){const key=nr+":"+nc;if(cells.has(key)&&!seen.has(key)){seen.add(key);queue.push(key);}}}
 if(seen.size!==cells.size)errors.push("Disconnected crossword");
 const intended=new Set(data.entries.filter(e=>e&&Number.isInteger(e.row)&&Number.isInteger(e.col)).map(e=>e.row+":"+e.col+":"+e.direction+":"+e.word?.length));
 for(const direction of ["across","down"] as const){const dr=direction==="down"?1:0,dc=direction==="across"?1:0;for(let r=0;r<s.size;r++)for(let c=0;c<s.size;c++){
  if(data.grid[r][c]===null||occupied(data.grid,r-dr,c-dc))continue;let length=0;for(let rr=r,cc=c;rr<s.size&&cc<s.size&&data.grid[rr][cc]!==null;rr+=dr,cc+=dc)length++;
  if(length>1&&!intended.has(r+":"+c+":"+direction+":"+length))errors.push("Unclued contiguous crossword run");
 }}
 if(!data.entries.some(e=>e.direction==="across")||!data.entries.some(e=>e.direction==="down"))errors.push("Both clue directions required");
 return [...new Set(errors)];
}
export function generateCrossword(settings:CrosswordSettings,source:Entry[],seed:number){
 const s=crosswordSettingsSchema.parse(settings);
 if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Invalid crossword seed");
 const pool=[...new Map((source??[]).filter(e=>alphabet.test(e?.normalized??"")&&e.normalized.length>=s.minLength&&e.normalized.length<=s.maxLength&&new Set(e.normalized).size>1).map(e=>[e.normalized,e.normalized])).values()];
 if(pool.length<s.count)throw Error("Not enough eligible crossword words");
 for(let retry=0;retry<48;retry++){
  const rng=seeded((seed^Math.imul(retry+1,0x9e3779b1))|0),grid=Array.from({length:s.size},()=>Array<string|null>(s.size).fill(null)),entries:CrosswordEntry[]=[];
  const shuffled=shuffle(pool,rng).sort((a,b)=>b.length-a.length);
  const first=shuffled[0],row=Math.floor(s.size/2),col=Math.floor((s.size-first.length)/2);
  for(let k=0;k<first.length;k++)grid[row][col+k]=first[k];
  entries.push({number:1,word:first,direction:"across",row,col,clue:""});
  for(const word of shuffled.slice(1)){
   if(entries.length===s.count)break;
   const candidates:{row:number;col:number;dir:"across"|"down";crosses:number}[]=[];
   for(const entry of entries)for(let a=0;a<entry.word.length;a++)for(let b=0;b<word.length;b++){
    if(entry.word[a]!==word[b])continue;
    const dir=entry.direction==="across"?"down":"across";
    const r=entry.row+(entry.direction==="down"?a:0)-(dir==="down"?b:0);
    const c=entry.col+(entry.direction==="across"?a:0)-(dir==="across"?b:0);
    const crosses=canPlace(grid,word,r,c,dir,true);
    if(crosses>0)candidates.push({row:r,col:c,dir,crosses});
   }
   if(!candidates.length)continue;
   candidates.sort((a,b)=>b.crosses-a.crosses);
   const best=candidates.slice(0,Math.min(8,candidates.length)),chosen=best[Math.floor(rng()*best.length)];
   for(let k=0;k<word.length;k++){const r=chosen.row+(chosen.dir==="down"?k:0),c=chosen.col+(chosen.dir==="across"?k:0);grid[r][c]=word[k];}
   entries.push({number:entries.length+1,word,direction:chosen.dir,row:chosen.row,col:chosen.col,clue:""});
  }
  if(entries.length!==s.count||!entries.some(e=>e.direction==="down"))continue;
  entries.sort((a,b)=>a.row-b.row||a.col-b.col||(a.direction==="across"?-1:1)-(b.direction==="across"?-1:1));
  // Crossword clue numbering uses the same number for across/down starting at the same cell.
  const cells=new Map<string,number>();let next=1;
  for(let i=0;i<entries.length;i++){const e=entries[i],k=e.row+":"+e.col;let number=cells.get(k);if(!number){number=next++;cells.set(k,number);}e.number=number;e.clue=clueFor(e.word,s.clueStyle,seed,i);}
  const data:CrosswordPayload={engine:"crossword",version:1,seed,settings:s,grid,entries};
  const answer:CrosswordAnswer={grid,words:entries.map(e=>({number:e.number,direction:e.direction,word:e.word}))};
  const errors=validateCrossword(data,answer);if(errors.length)continue;
  const score=Math.min(100,Math.round(s.count*3+s.size*1.6+(s.clueStyle==="anagram"?12:0)));
  return {data,answer,difficultyScore:{score,label:score<45?"Easy":score<75?"Medium":"Hard",breakdown:{size:s.size,words:s.count}},qualityScore:100};
 }
 throw Error("Could not fit a connected crossword using this source; try a smaller word count or larger word pool.");
}
