import {z} from "zod";
import {seeded} from "./word-search";

export const kakuroSettingsSchema=z.object({
 size:z.union([z.literal(5),z.literal(7),z.literal(9)]),
 difficulty:z.enum(["Easy","Medium","Hard","Expert"]),
 symmetric:z.boolean(),
}).strict();
export type KakuroSettings=z.infer<typeof kakuroSettingsSchema>;
export type KakuroCell={kind:"block";right?:number;down?:number}|{kind:"white";given:number|null};
export type KakuroPayload={engine:"kakuro";version:1;seed:number;settings:KakuroSettings;grid:KakuroCell[][];givens:number;difficultyEvidence:{givens:number;target:number;solverNodes:number;unique:boolean;whiteCells:number}};
export type KakuroAnswer={grid:number[][]};
type Run={cells:number[];sum:number};
const levels=["Easy","Medium","Hard","Expert"] as const;
const counts:Record<number,Record<KakuroSettings["difficulty"],number>>={
 5:{Easy:12,Medium:10,Hard:8,Expert:6},
 7:{Easy:25,Medium:22,Hard:19,Expert:16},
 9:{Easy:48,Medium:42,Hard:36,Expert:30}
};
const validSeed=(seed:number)=>Number.isInteger(seed)&&seed>=-2147483648&&seed<=2147483647;
const shuffle=<T,>(v:T[],rng:()=>number):T[]=>{const a=[...v];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const inside=(r:number,c:number,n:number)=>r>=0&&c>=0&&r<n&&c<n;
export function kakuroPreset(level:string):KakuroSettings{return {size:level==="Easy"?5:level==="Medium"?7:9,difficulty:levels.includes(level as KakuroSettings["difficulty"])?level as KakuroSettings["difficulty"]:"Medium",symmetric:true};}
function isWhite(r:number,c:number,n:number){
 if(r===0||c===0)return false;
 if(n===7&&r>=3&&r<=4&&c>=3&&c<=4)return false;
 if(n===9&&r>=4&&r<=5&&c>=4&&c<=5)return false;
 return true;
}
function validTopology(grid:KakuroCell[][],n:number){
 return Array.isArray(grid)&&grid.length===n&&grid.every((row,r)=>Array.isArray(row)&&row.length===n&&row.every((cell,c)=>cell&&typeof cell==="object"&&cell.kind===(isWhite(r,c,n)?"white":"block")&&(cell.kind==="block"?!("given" in cell):("given" in cell)&&(cell.given===null||Number.isInteger(cell.given)&&cell.given>=1&&cell.given<=9))));
}
function index(r:number,c:number,n:number){return r*n+c;}
function readRuns(grid:KakuroCell[][],n:number):Run[]{
 const runs:Run[]=[];
 for(let r=0;r<n;r++)for(let c=0;c<n;c++){
  const cell=grid[r][c];if(cell.kind!=="block")continue;
  for(const direction of ["right","down"] as const){
   let y=r+(direction==="down"?1:0),x=c+(direction==="right"?1:0);
   const cells:number[]=[];
   while(inside(y,x,n)&&grid[y][x].kind==="white"){cells.push(index(y,x,n));y+=direction==="down"?1:0;x+=direction==="right"?1:0;}
   if(cells.length){if(cells.length<2||cells.length>9)throw Error("Kakuro run requires 2–9 white cells");runs.push({cells,sum:cell[direction]??0});}
   else if(cell[direction]!==undefined)throw Error("Unexpected Kakuro clue");
  }
 }
 return runs;
}
export function solveKakuro(data:KakuroPayload,limit=2,budget=250000){
 const n=data?.settings?.size;
 if(![5,7,9].includes(n)||!validTopology(data.grid,n))return {count:0,first:null as number[][]|null,nodes:0,timedOut:false};
 let runs:Run[];try{runs=readRuns(data.grid,n);}catch{return {count:0,first:null as number[][]|null,nodes:0,timedOut:false};}
 const references:Run[][]=Array.from({length:n*n},()=>[]);
 for(const run of runs)for(const key of run.cells)references[key].push(run);
 const values=Array<number>(n*n).fill(0),white:number[]=[];
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(data.grid[r][c].kind==="white"){const k=index(r,c,n);white.push(k);values[k]=(data.grid[r][c] as {given:number|null}).given??0;}
 if(white.some(k=>references[k].length!==2)||runs.some(x=>!Number.isInteger(x.sum)||x.sum<3||x.sum>45))return {count:0,first:null as number[][]|null,nodes:0,timedOut:false};
 const options=(k:number)=>{
  let mask=0x1ff;
  for(const run of references[k]){let used=0,sum=0;
   for(const i of run.cells)if(i!==k&&values[i]){const b=1<<(values[i]-1);if(used&b)return 0;used|=b;sum+=values[i];}
   const free=run.cells.filter(i=>i!==k&&!values[i]).length,valid:number[]=[];
   for(let v=1;v<=9;v++){const b=1<<(v-1);if(used&b)continue;const needed=run.sum-sum-v;
    if(!free){if(needed===0)valid.push(v);continue;}
    const available=Array.from({length:9},(_,a)=>a+1).filter(a=>a!==v&&!(used&(1<<(a-1))));
    if(available.length<free)continue;
    const lo=available.slice(0,free).reduce((a,b)=>a+b,0),hi=available.slice(-free).reduce((a,b)=>a+b,0);
    if(needed>=lo&&needed<=hi)valid.push(v);
   }
   const allowed=valid.reduce((acc,v)=>acc|(1<<(v-1)),0);mask&=allowed;
  }
  return mask;
 };
 let count=0,first:number[][]|null=null,nodes=0,timedOut=false;
 const visit=()=>{
  if(count>=limit||timedOut)return;
  if(++nodes>budget){timedOut=true;return;}
  let chosen=-1,best=0,bestCount=10;
  for(const k of white)if(!values[k]){const mask=options(k);let bits=mask,quantity=0;while(bits){quantity++;bits&=bits-1;}if(!quantity)return;if(quantity<bestCount){chosen=k;best=mask;bestCount=quantity;}}
  if(chosen<0){for(const run of runs){const digits=run.cells.map(k=>values[k]);if(new Set(digits).size!==digits.length||digits.reduce((a,b)=>a+b,0)!==run.sum)return;}count++;if(!first)first=Array.from({length:n},(_,r)=>values.slice(r*n,r*n+n));return;}
  for(let optionsMask=best;optionsMask&&count<limit&&!timedOut;optionsMask&=optionsMask-1){const v=1+Math.log2(optionsMask&-optionsMask);values[chosen]=v;visit();values[chosen]=0;}
 };
 // Validate givens before entering search.
 for(const run of runs){const given=run.cells.map(k=>values[k]).filter(Boolean);if(new Set(given).size!==given.length||given.reduce((a,b)=>a+b,0)>run.sum)return {count:0,first:null as number[][]|null,nodes:0,timedOut:false};}
 visit();return {count,first,nodes,timedOut};
}
export function validateKakuro(data:KakuroPayload,answer:KakuroAnswer):string[]{
 if(data?.engine!=="kakuro"||data.version!==1||!validSeed(data.seed)||!kakuroSettingsSchema.safeParse(data.settings).success)return ["Invalid Kakuro contract"];
 const n=data.settings.size,errors:string[]=[];
 if(!validTopology(data.grid,n))return ["Malformed Kakuro geometry or givens"];
 if(!Array.isArray(answer?.grid)||answer.grid.length!==n||answer.grid.some(row=>!Array.isArray(row)||row.length!==n||row.some(v=>!Number.isInteger(v)||v<0||v>9)))return ["Invalid Kakuro solution grid"];
 let runs:Run[];try{runs=readRuns(data.grid,n);}catch(e){return [e instanceof Error?e.message:"Invalid Kakuro clue"];}
 const ref=Array(n*n).fill(0),givens=data.grid.flat().filter(c=>c.kind==="white"&&c.given!==null).length,white=data.grid.flat().filter(c=>c.kind==="white").length;
 for(const run of runs){for(const k of run.cells)ref[k]++;const digits=run.cells.map(k=>answer.grid[Math.floor(k/n)][k%n]);if(digits.some(v=>v===0)||new Set(digits).size!==digits.length||digits.reduce((a,b)=>a+b,0)!==run.sum)errors.push("Invalid Kakuro clue total or duplicate digit");}
 for(let r=0;r<n;r++)for(let c=0;c<n;c++){const k=index(r,c,n),cell=data.grid[r][c],value=answer.grid[r][c];if(cell.kind==="white"){if(ref[k]!==2)errors.push("Every Kakuro white cell needs across/down runs");if(cell.given!==null&&cell.given!==value)errors.push("Kakuro given and answer disagree");if(value===0)errors.push("Missing Kakuro answer digit");}else if(value!==0)errors.push("Kakuro black cell has answer digit");}
 const evidence=data.difficultyEvidence,goal=counts[n][data.settings.difficulty];
 if(!Number.isInteger(data.givens)||data.givens!==givens||givens<goal||givens>white)errors.push("Invalid Kakuro given count");
 if(!evidence||evidence.givens!==givens||evidence.target!==goal||evidence.whiteCells!==white||evidence.unique!==true||!Number.isInteger(evidence.solverNodes)||evidence.solverNodes<1)errors.push("Missing or corrupted Kakuro difficulty evidence");
 if(data.settings.symmetric)for(let r=1;r<n;r++)for(let c=1;c<n;c++)if(data.grid[r][c].kind==="white"&&data.grid[n-r][n-c].kind==="white"&&Boolean((data.grid[r][c] as {given:number|null}).given)!==Boolean((data.grid[n-r][n-c] as {given:number|null}).given))errors.push("Non-symmetric Kakuro givens");
 if(errors.length)return [...new Set(errors)];
 const result=solveKakuro(data,2,250000);
 if(result.timedOut)return ["Kakuro solver exceeded its verification budget"];
 if(result.count!==1||!result.first)return ["Kakuro must have exactly one solution"];
 if(JSON.stringify(result.first)!==JSON.stringify(answer.grid))return ["Canonical Kakuro answer mismatch"];
 if(result.nodes!==evidence.solverNodes)return ["Kakuro solver evidence mismatch"];
 return [];
}
export function generateKakuro(settings:KakuroSettings,_source:unknown,seed:number){
 const s=kakuroSettingsSchema.parse(settings);if(!validSeed(seed))throw Error("Invalid Kakuro signed seed");
 const n=s.size,rng=seeded(seed),digitOrder=shuffle([1,2,3,4,5,6,7,8,9],rng),rowShift=shuffle(Array.from({length:n-1},(_,i)=>i),rng),colShift=shuffle(Array.from({length:n-1},(_,i)=>i),rng);
 const solved=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>isWhite(r,c,n)?digitOrder[(rowShift[r-1]+colShift[c-1])%9]:0));
 const grid:KakuroCell[][]=Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>isWhite(r,c,n)?{kind:"white",given:solved[r][c]}:{kind:"block"}));
 for(let r=0;r<n;r++)for(let c=0;c<n;c++){const cell=grid[r][c];if(cell.kind!=="block")continue;
  for(const dir of ["right","down"] as const){let y=r+(dir==="down"?1:0),x=c+(dir==="right"?1:0),sum=0,num=0;while(inside(y,x,n)&&isWhite(y,x,n)){sum+=solved[y][x];num++;y+=dir==="down"?1:0;x+=dir==="right"?1:0;}if(num>=2)cell[dir]=sum;else if(num===1)throw Error("Kakuro layout has isolated run");}
 }
 const target=counts[n][s.difficulty],keys=shuffle(grid.flatMap((row,r)=>row.flatMap((cell,c)=>cell.kind==="white"?[index(r,c,n)]:[])),rng),visited=new Set<number>();
 for(const k of keys){const current=grid.flat().filter(v=>v.kind==="white"&&v.given!==null).length;if(current<=target)break;if(visited.has(k))continue;
  const r=Math.floor(k/n),c=k%n,other=s.symmetric?index(n-r,n-c,n):k;visited.add(k);visited.add(other);
  const cells=[k,...(k===other?[]:[other])].filter(i=>grid[Math.floor(i/n)][i%n].kind==="white");
  if(current-cells.length<target)continue;
  const originals=cells.map(i=>(grid[Math.floor(i/n)][i%n] as {kind:"white";given:number|null}).given);
  cells.forEach(i=>{(grid[Math.floor(i/n)][i%n] as {kind:"white";given:number|null}).given=null;});
  const candidate:KakuroPayload={engine:"kakuro",version:1,seed,settings:s,grid,givens:0,difficultyEvidence:{givens:0,target,solverNodes:0,unique:false,whiteCells:0}};
  const trial=solveKakuro(candidate,2,250000);
  if(trial.count!==1||trial.timedOut)cells.forEach((i,j)=>{(grid[Math.floor(i/n)][i%n] as {kind:"white";given:number|null}).given=originals[j];});
 }
 const resultGrid:gridType=grid;const total=resultGrid.flat().filter(v=>v.kind==="white"&&v.given!==null).length;
 const provisional:KakuroPayload={engine:"kakuro",version:1,seed,settings:s,grid,givens:total,difficultyEvidence:{givens:total,target,solverNodes:0,unique:false,whiteCells:resultGrid.flat().filter(v=>v.kind==="white").length}};
 const solvedAgain=solveKakuro(provisional,2,250000);
 provisional.difficultyEvidence.solverNodes=solvedAgain.nodes;provisional.difficultyEvidence.unique=solvedAgain.count===1&&!solvedAgain.timedOut;
 const answer:KakuroAnswer={grid:solved};const problems=validateKakuro(provisional,answer);
 if(problems.length)throw Error("Generated Kakuro validation failed: "+problems.join("; "));
 return {data:provisional,answer,difficultyScore:{score:Math.min(100,Math.round((1-total/provisional.difficultyEvidence.whiteCells)*90+Math.log2(solvedAgain.nodes+1)*2)),label:s.difficulty,breakdown:{size:n,givens:total,target,whiteCells:provisional.difficultyEvidence.whiteCells,solverNodes:solvedAgain.nodes}},qualityScore:100};
}
type gridType=KakuroCell[][];
