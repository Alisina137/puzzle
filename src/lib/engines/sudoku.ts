import {z} from "zod";
import {seeded} from "./word-search";

export const sudokuSettingsSchema=z.object({
 size:z.union([z.literal(4),z.literal(6),z.literal(9)]),
 difficulty:z.enum(["Easy","Medium","Hard","Expert"]),
 symmetric:z.boolean(),
}).strict();
export type SudokuSettings=z.infer<typeof sudokuSettingsSchema>;
export type SudokuGrid=number[][];
export type SudokuPayload={engine:"sudoku";version:1;seed:number;settings:SudokuSettings;grid:SudokuGrid;clues:number;difficultyEvidence:{clues:number;target:number;solverNodes:number;unique:boolean}};
export type SudokuAnswer={grid:SudokuGrid};
const boxes=(n:number):[number,number]=>n===6?[2,3]:n===4?[2,2]:[3,3];
const bit=(v:number)=>1<<(v-1);
const full=(n:number)=>(1<<n)-1;
function shuffled<T>(array:T[],rng:()=>number){const a=[...array];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const countClues=(grid:SudokuGrid)=>grid.flat().filter(Boolean).length;
const isGrid=(g:unknown,n:number,allowZero:boolean):g is SudokuGrid=>Array.isArray(g)&&g.length===n&&g.every(row=>Array.isArray(row)&&row.length===n&&row.every(v=>Number.isInteger(v)&&v>=(allowZero?0:1)&&v<=n));
function boxIndex(r:number,c:number,n:number){const [br,bc]=boxes(n);return Math.floor(r/br)*(n/bc)+Math.floor(c/bc);}
export type SudokuSolve={count:number;first:SudokuGrid|null;nodes:number;timedOut:boolean};
export function solveSudoku(input:SudokuGrid,limit=2,budget=300000):SudokuSolve{
 const n=input.length;
 if(![4,6,9].includes(n)||!isGrid(input,n,true))return {count:0,first:null,nodes:0,timedOut:false};
 const rows=new Array<number>(n).fill(0),cols=new Array<number>(n).fill(0),box=new Array<number>(n).fill(0),grid=input.map(row=>[...row]);let invalid=false;
 for(let r=0;r<n;r++)for(let c=0;c<n;c++){const v=grid[r][c];if(!v)continue;const mask=bit(v),b=boxIndex(r,c,n);if((rows[r]|cols[c]|box[b])&mask)invalid=true;rows[r]|=mask;cols[c]|=mask;box[b]|=mask;}
 if(invalid)return {count:0,first:null,nodes:0,timedOut:false};
 let count=0,first:SudokuGrid|null=null,nodes=0,timedOut=false;
 const visit=()=>{
  if(count>=limit||timedOut)return;
  if(++nodes>budget){timedOut=true;return;}
  let bestR=-1,bestC=-1,bestMask=0,smallest=n+1;
  for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(!grid[r][c]){
   const available=full(n)&~(rows[r]|cols[c]|box[boxIndex(r,c,n)]);
   let possibilities=0;for(let value=available;value;value&=value-1)possibilities++;
   if(!possibilities)return;
   if(possibilities<smallest){smallest=possibilities;bestR=r;bestC=c;bestMask=available;}
  }
  if(bestR<0){count++;if(!first)first=grid.map(row=>[...row]);return;}
  const b=boxIndex(bestR,bestC,n);
  for(let bits=bestMask;bits&&count<limit&&!timedOut;bits&=bits-1){
   const m=bits&-bits,value=Math.log2(m)+1;
   grid[bestR][bestC]=value;rows[bestR]|=m;cols[bestC]|=m;box[b]|=m;
   visit();
   grid[bestR][bestC]=0;rows[bestR]&=~m;cols[bestC]&=~m;box[b]&=~m;
  }
 };
 visit();return {count,first,nodes,timedOut};
}
export function sudokuPreset(level:string):SudokuSettings{return {size:level==="Easy"?4:level==="Medium"?6:9,difficulty:level==="Easy"||level==="Medium"||level==="Hard"||level==="Expert"?level:"Medium",symmetric:true};}
function goal(s:SudokuSettings){const targets:{[size:number]:Record<SudokuSettings["difficulty"],number>}={
 4:{Easy:12,Medium:10,Hard:8,Expert:6},
 6:{Easy:29,Medium:25,Hard:22,Expert:19},
 9:{Easy:45,Medium:38,Hard:33,Expert:29}
 };return targets[s.size][s.difficulty];}
function permutedSolution(n:number,rng:()=>number):SudokuGrid{
 const [br,bc]=boxes(n);
 const order=(groupSize:number)=>shuffled(Array.from({length:n/groupSize},(_,i)=>i),rng).flatMap(group=>shuffled(Array.from({length:groupSize},(_,i)=>i),rng).map(index=>group*groupSize+index));
 const rowOrder=order(br),colOrder=order(bc),digits=shuffled(Array.from({length:n},(_,i)=>i+1),rng);
 const result=rowOrder.map(r=>colOrder.map(c=>digits[(r*bc+Math.floor(r/br)+c)%n]));
 return result;
}
export function validateSudoku(data:SudokuPayload,answer:SudokuAnswer):string[]{
 if(data?.engine!=="sudoku"||data.version!==1||!Number.isInteger(data.seed)||data.seed< -2147483648||data.seed>2147483647||!sudokuSettingsSchema.safeParse(data.settings).success)return ["Invalid Sudoku contract"];
 const n=data.settings.size;
 if(!isGrid(data.grid,n,true)||!isGrid(answer?.grid,n,false))return ["Invalid Sudoku grid dimensions or digits"];
 const errors:string[]=[];
 if(!Number.isInteger(data.clues)||data.clues!==countClues(data.grid)||data.clues<n||data.clues>n*n)errors.push("Incorrect Sudoku given count");
 const target=goal(data.settings);
 const evidence=data.difficultyEvidence;
 if(!evidence||evidence.clues!==data.clues||evidence.target!==target||evidence.unique!==true||!Number.isInteger(evidence.solverNodes)||evidence.solverNodes<1)errors.push("Missing or inconsistent Sudoku difficulty evidence");
 if(data.clues<target||data.clues>target+Math.max(6,Math.ceil(n*n*.15)))errors.push("Sudoku clue count misses difficulty target");
 if(data.settings.symmetric)for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(Boolean(data.grid[r][c])!==Boolean(data.grid[n-1-r][n-1-c]))errors.push("Sudoku givens are not rotationally symmetric");
 for(let r=0;r<n;r++)for(let c=0;c<n;c++)if(data.grid[r][c]!==0&&data.grid[r][c]!==answer.grid[r][c])errors.push("Sudoku given differs from solution");
 for(let r=0;r<n;r++){if(new Set(answer.grid[r]).size!==n||new Set(answer.grid.map(row=>row[r])).size!==n)errors.push("Invalid Sudoku answer row or column");}
 const [br,bc]=boxes(n);
 for(let r=0;r<n;r+=br)for(let c=0;c<n;c+=bc){const values=[];for(let y=r;y<r+br;y++)for(let x=c;x<c+bc;x++)values.push(answer.grid[y][x]);if(new Set(values).size!==n)errors.push("Invalid Sudoku answer box");}
 if(errors.length)return [...new Set(errors)];
 const solved=solveSudoku(data.grid,2,300000);
 if(solved.timedOut)return ["Sudoku uniqueness solver exceeded its budget"];
 if(solved.count!==1||!solved.first)return ["Sudoku has zero or multiple solutions"];
 if(JSON.stringify(solved.first)!==JSON.stringify(answer.grid))return ["Canonical Sudoku solution mismatch"];
 if(solved.nodes!==evidence.solverNodes)errors.push("Sudoku solver evidence mismatch");
 return [...new Set(errors)];
}
export function generateSudoku(settings:SudokuSettings,_source:unknown,seed:number){
 const s=sudokuSettingsSchema.parse(settings);
 if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Invalid Sudoku signed seed");
 const n=s.size,rng=seeded(seed),target=goal(s),solved=permutedSolution(n,rng),grid=solved.map(row=>[...row]);
 const locations=shuffled(Array.from({length:n*n},(_,i)=>i),rng),visited=new Set<number>();
 for(const index of locations){
  if(countClues(grid)<=target)break;
  if(visited.has(index))continue;
  const other=s.symmetric?n*n-1-index:index;visited.add(index);visited.add(other);
  const cells=[index,...(other!==index?[other]:[])],active=cells.filter(i=>grid[Math.floor(i/n)][i%n]!==0);
  if(!active.length||countClues(grid)-active.length<target)continue;
  const values=active.map(i=>grid[Math.floor(i/n)][i%n]);
  active.forEach(i=>{grid[Math.floor(i/n)][i%n]=0;});
  const test=solveSudoku(grid,2,300000);
  if(test.timedOut||test.count!==1)active.forEach((i,k)=>{grid[Math.floor(i/n)][i%n]=values[k];});
 }
 const result=solveSudoku(grid,2,300000);
 const data:SudokuPayload={engine:"sudoku",version:1,seed,settings:s,grid,clues:countClues(grid),difficultyEvidence:{clues:countClues(grid),target,solverNodes:result.nodes,unique:result.count===1&&!result.timedOut}};
 const answer:SudokuAnswer={grid:solved};
 const errors=validateSudoku(data,answer);
 if(errors.length)throw Error("Sudoku generator validation failed: "+errors.join("; "));
 const score=Math.min(100,Math.round((1-data.clues/(n*n))*90+Math.log2(1+result.nodes)*2));
 return {data,answer,difficultyScore:{score,label:s.difficulty,breakdown:{size:n,box:boxes(n).join("x"),clues:data.clues,target,solverNodes:result.nodes,symmetric:s.symmetric}},qualityScore:100};
}
