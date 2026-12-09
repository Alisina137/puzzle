import {z} from "zod";
import {seeded} from "./word-search";

export const nonogramSettingsSchema=z.object({size:z.union([z.literal(5),z.literal(10),z.literal(15)]),difficulty:z.enum(["Easy","Medium","Hard","Expert"]),symmetric:z.boolean()}).strict();
export type NonogramSettings=z.infer<typeof nonogramSettingsSchema>;
export type NonogramPayload={engine:"nonogram";version:1;seed:number;settings:NonogramSettings;rowClues:number[][];columnClues:number[][];difficultyEvidence:{solverNodes:number;unique:boolean;filled:number}};
export type NonogramAnswer={grid:number[][]};
const validSeed=(s:number)=>Number.isInteger(s)&&s>=-2147483648&&s<=2147483647;
export function nonogramPreset(level:string):NonogramSettings{const difficulty=nonogramSettingsSchema.shape.difficulty.safeParse(level);return {size:level==="Easy"?5:level==="Medium"?10:15,difficulty:difficulty.success?difficulty.data:"Medium",symmetric:false};}
export function lineClues(line:number[]):number[]{const clues:number[]=[];let run=0;for(const v of line){if(v===1)run++;else if(run){clues.push(run);run=0;}}if(run)clues.push(run);return clues.length?clues:[0];}
const validClues=(clues:unknown,n:number):clues is number[][]=>Array.isArray(clues)&&clues.length===n&&clues.every(line=>Array.isArray(line)&&line.length>0&&(line.length===1&&line[0]===0||line.every(v=>Number.isInteger(v)&&v>0&&v<=n)&&line.reduce((a,b)=>a+b,0)+line.length-1<=n));
function patterns(n:number,clues:number[]):number[]{if(clues.length===1&&clues[0]===0)return [0];const result:number[]=[];function build(i:number,start:number,mask:number){if(i===clues.length){result.push(mask);return;}const remaining=clues.slice(i+1).reduce((a,b)=>a+b,0)+clues.length-i-1;for(let pos=start;pos+clues[i]+remaining<=n;pos++)build(i+1,pos+clues[i]+1,mask|(((1<<clues[i])-1)<<pos));}build(0,0,0);return result;}
// Independent clue-only solver. Propagate compatible row/column masks, then branch on
// the smallest unresolved line. The canonical answer is never an input to search.
export function solveNonogram(data:Pick<NonogramPayload,"settings"|"rowClues"|"columnClues">,limit=2,budget=20000){
 const n=data?.settings?.size;let count=0,nodes=0,timedOut=false,first:number[][]|null=null;
 if(![5,10,15].includes(n)||!validClues(data.rowClues,n)||!validClues(data.columnClues,n)||!Number.isInteger(limit)||limit<1||!Number.isInteger(budget)||budget<1)return {count,first,nodes,timedOut};
 const full=(1<<n)-1;
 function propagate(rows:number[][],cols:number[][]):boolean{
  let changed=true;
  while(changed){changed=false;
   for(const [from,to] of [[rows,cols],[cols,rows]] as const)for(let i=0;i<n;i++){
    const line=from[i];if(!line.length)return false;let all=full,any=0;for(const mask of line){all&=mask;any|=mask;}
    for(let j=0;j<n;j++){const bit=1<<j,other=1<<i;if(!(all&bit)&&(any&bit))continue;const required=Boolean(all&bit),old=to[j];const next=old.filter(mask=>Boolean(mask&other)===required);if(!next.length)return false;if(next.length!==old.length){to[j]=next;changed=true;}}
   }
  }return true;
 }
 function visit(rows:number[][],cols:number[][]){if(count>=limit||timedOut)return;if(++nodes>budget){timedOut=true;return;}if(!propagate(rows,cols))return;
  let axis=0,index=-1,best=Infinity;for(const [a,lines] of [rows,cols].entries())for(let i=0;i<n;i++)if(lines[i].length>1&&lines[i].length<best){axis=a;index=i;best=lines[i].length;}
  if(index<0){count++;if(!first)first=rows.map(line=>Array.from({length:n},(_,c)=>(line[0]>>c)&1));return;}
  for(const mask of (axis===0?rows:cols)[index]){const rr=rows.slice(),cc=cols.slice();(axis===0?rr:cc)[index]=[mask];visit(rr,cc);if(count>=limit||timedOut)break;}
 }
 visit(data.rowClues.map(v=>patterns(n,v)),data.columnClues.map(v=>patterns(n,v)));return {count,first,nodes,timedOut};
}
export function validateNonogram(data:NonogramPayload,answer:NonogramAnswer):string[]{
 if(data?.engine!=="nonogram"||data.version!==1||!validSeed(data.seed)||!nonogramSettingsSchema.safeParse(data.settings).success)return ["Invalid Nonogram contract"];
 const n=data.settings.size,g=answer?.grid;if(!validClues(data.rowClues,n)||!validClues(data.columnClues,n))return ["Invalid Nonogram clues"];
 if(!Array.isArray(g)||g.length!==n||g.some(row=>!Array.isArray(row)||row.length!==n||row.some(v=>v!==0&&v!==1)))return ["Invalid Nonogram answer grid"];
 if(JSON.stringify(g.map(lineClues))!==JSON.stringify(data.rowClues)||JSON.stringify(Array.from({length:n},(_,c)=>lineClues(g.map(row=>row[c]))))!==JSON.stringify(data.columnClues))return ["Nonogram answer does not match clues"];
 if(data.settings.symmetric&&g.some((row,r)=>row.some((v,c)=>v!==g[n-r-1][n-c-1])))return ["Nonogram symmetry mismatch"];
 const filled=g.flat().reduce((a,b)=>a+b,0);if(filled===0||filled===n*n)return ["Trivial Nonogram picture"];
 const result=solveNonogram(data);if(result.timedOut||result.count!==1||JSON.stringify(result.first)!==JSON.stringify(g))return ["Nonogram does not have one verified canonical solution"];
 if(data.difficultyEvidence?.unique!==true||data.difficultyEvidence.filled!==filled||data.difficultyEvidence.solverNodes!==result.nodes)return ["Invalid Nonogram solver evidence"];
 return [];
}
export function generateNonogram(settings:NonogramSettings,_source:unknown,seed:number){
 const s=nonogramSettingsSchema.parse(settings);if(!validSeed(seed))throw Error("Invalid Nonogram signed seed");
 const n=s.size,rng=seeded(seed),density={Easy:.72,Medium:.64,Hard:.58,Expert:.52}[s.difficulty];
 for(let attempt=0;attempt<180;attempt++){
  const grid=Array.from({length:n},()=>Array<number>(n).fill(0));
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){const k=r*n+c;if(s.symmetric&&k>n*n-1-k)continue;const v=rng()<density?1:0;grid[r][c]=v;if(s.symmetric)grid[n-r-1][n-c-1]=v;}
  const filled=grid.flat().reduce((a,b)=>a+b,0);if(filled<n||filled>n*n-n)continue;
  const data:NonogramPayload={engine:"nonogram",version:1,seed,settings:s,rowClues:grid.map(lineClues),columnClues:Array.from({length:n},(_,c)=>lineClues(grid.map(row=>row[c]))),difficultyEvidence:{solverNodes:0,unique:false,filled}};
  const result=solveNonogram(data,2,2000);if(result.timedOut||result.count!==1||JSON.stringify(result.first)!==JSON.stringify(grid))continue;
  data.difficultyEvidence={solverNodes:result.nodes,unique:true,filled};const answer={grid};
  if(validateNonogram(data,answer).length)continue;
  return {data,answer,difficultyScore:{score:Math.min(100,Math.round(n*3+Math.log2(result.nodes+1)*8+(1-filled/(n*n))*35)),label:s.difficulty,breakdown:{size:n,filled,solverNodes:result.nodes}},qualityScore:100};
 }
 throw Error("Unable to generate a unique Nonogram within the search budget");
}
