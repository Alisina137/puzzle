import {z} from "zod";
import {seeded} from "./word-search";

export const mazeSettingsSchema=z.object({
  rows:z.number().int().min(4).max(40),
  columns:z.number().int().min(4).max(40),
  cellStyle:z.enum(["square"]).default("square"),
}).strict();
export type MazeSettings=z.infer<typeof mazeSettingsSchema>;
export type MazeCell={north:boolean;east:boolean;south:boolean;west:boolean};
export type MazePoint={row:number;col:number};
export type MazeOpening=MazePoint&{side:"north"|"east"|"south"|"west"};
export type MazePayload={engine:"maze";version:1;seed:number;settings:MazeSettings;cells:MazeCell[][];entrance:MazeOpening;exit:MazeOpening};
export type MazeAnswer={path:MazePoint[]};
const dirs=[{side:"north",dr:-1,dc:0,opposite:"south"},{side:"east",dr:0,dc:1,opposite:"west"},{side:"south",dr:1,dc:0,opposite:"north"},{side:"west",dr:0,dc:-1,opposite:"east"}] as const;
export function mazePreset(difficulty:string):MazeSettings{
 const n=difficulty==="Easy"?8:difficulty==="Hard"?24:difficulty==="Expert"?40:14;
 return {rows:n,columns:n,cellStyle:"square"};
}
const id=(r:number,c:number,columns:number)=>r*columns+c;
export function validateMaze(data:MazePayload,answer:MazeAnswer):string[]{
 const e:string[]=[];
 if(data?.engine!=="maze"||data.version!==1||!mazeSettingsSchema.safeParse(data.settings).success)return ["Invalid maze engine contract"];
 const {rows,columns}=data.settings;
 if(!Array.isArray(data.cells)||data.cells.length!==rows||!data.cells.every(row=>Array.isArray(row)&&row.length===columns&&row.every(c=>c&&dirs.every(d=>typeof c[d.side]==="boolean"))))return ["Invalid maze dimensions or walls"];
 const boundary=(o:MazeOpening)=>o&&Number.isInteger(o.row)&&Number.isInteger(o.col)&&o.row>=0&&o.row<rows&&o.col>=0&&o.col<columns&&dirs.some(d=>o.side===d.side&&(o.row+d.dr<0||o.col+d.dc<0||o.row+d.dr>=rows||o.col+d.dc>=columns));
 if(!boundary(data.entrance)||!boundary(data.exit)||id(data.entrance.row,data.entrance.col,columns)===id(data.exit.row,data.exit.col,columns))return ["Invalid boundary openings"];
 const openings:string[]=[];let edges=0;
 for(let r=0;r<rows;r++)for(let c=0;c<columns;c++)for(const d of dirs){
  const nr=r+d.dr,nc=c+d.dc,v=data.cells[r][c][d.side];
  if(nr<0||nc<0||nr>=rows||nc>=columns){if(!v)openings.push(r+":"+c+":"+d.side);}
  else if(v!==data.cells[nr][nc][d.opposite])e.push("Asymmetric walls");
  else if(!v&&(d.side==="east"||d.side==="south"))edges++;
 }
 const expected=[data.entrance,data.exit].map(o=>o.row+":"+o.col+":"+o.side);
 if(openings.length!==2||expected.some(x=>!openings.includes(x)))e.push("Maze must have exactly two designated boundary openings");
 if(edges!==rows*columns-1)e.push("Maze must contain exactly N-1 internal connections");
 const neighbors=(p:MazePoint)=>dirs.flatMap(d=>{const nr=p.row+d.dr,nc=p.col+d.dc;return nr>=0&&nc>=0&&nr<rows&&nc<columns&&!data.cells[p.row][p.col][d.side]?[{row:nr,col:nc}]:[];});
 const visited=new Set<number>(),todo:MazePoint[]=[{row:data.entrance.row,col:data.entrance.col}];
 while(todo.length){const p=todo.pop()!,k=id(p.row,p.col,columns);if(visited.has(k))continue;visited.add(k);todo.push(...neighbors(p));}
 if(visited.size!==rows*columns)e.push("Maze graph disconnected");
 const path=answer?.path;
 if(!Array.isArray(path)||!path.length||path.length>rows*columns||path.some(p=>!p||!Number.isInteger(p.row)||!Number.isInteger(p.col)||p.row<0||p.col<0||p.row>=rows||p.col>=columns))e.push("Invalid answer path");
 else{
  if(path[0].row!==data.entrance.row||path[0].col!==data.entrance.col||path[path.length-1].row!==data.exit.row||path[path.length-1].col!==data.exit.col)e.push("Answer endpoints incorrect");
  const unique=new Set(path.map(p=>id(p.row,p.col,columns)));
  if(unique.size!==path.length)e.push("Answer path revisits a cell");
  for(let i=1;i<path.length;i++)if(!neighbors(path[i-1]).some(p=>p.row===path[i].row&&p.col===path[i].col))e.push("Answer crosses a wall or jumps");
 }
 return [...new Set(e)];
}
export function generateMaze(settings:MazeSettings,_resource:unknown,seed:number){
 const s=mazeSettingsSchema.parse(settings),rng=seeded(seed),{rows,columns}=s;
 const cells:MazeCell[][]=Array.from({length:rows},()=>Array.from({length:columns},()=>({north:true,east:true,south:true,west:true})));
 const seen=new Set<number>([0]),stack:MazePoint[]=[{row:0,col:0}];
 while(stack.length){
  const p=stack[stack.length-1];
  const options=dirs.filter(d=>{const nr=p.row+d.dr,nc=p.col+d.dc;return nr>=0&&nc>=0&&nr<rows&&nc<columns&&!seen.has(id(nr,nc,columns));});
  if(!options.length){stack.pop();continue;}
  const d=options[Math.floor(rng()*options.length)],nr=p.row+d.dr,nc=p.col+d.dc;
  cells[p.row][p.col][d.side]=false;cells[nr][nc][d.opposite]=false;seen.add(id(nr,nc,columns));stack.push({row:nr,col:nc});
 }
 const entrance:MazeOpening={row:0,col:0,side:"west"};
 const exit:MazeOpening={row:rows-1,col:columns-1,side:"east"};
 cells[0][0].west=false;cells[rows-1][columns-1].east=false;
 const start=id(0,0,columns),end=id(rows-1,columns-1,columns);
 const queue=[start],parents=new Map<number,number>([[start,-1]]);
 for(let head=0;head<queue.length&&!parents.has(end);head++){
  const current=queue[head],r=Math.floor(current/columns),c=current%columns;
  for(const d of dirs){const nr=r+d.dr,nc=c+d.dc;if(nr<0||nc<0||nr>=rows||nc>=columns||cells[r][c][d.side])continue;
   const next=id(nr,nc,columns);if(!parents.has(next)){parents.set(next,current);queue.push(next);}
  }
 }
 const path:MazePoint[]=[];for(let at=end;at!==-1;at=parents.get(at)??-1){path.push({row:Math.floor(at/columns),col:at%columns});if(at!==start&&!parents.has(at))throw Error("Maze path unavailable");}
 path.reverse();
 const data:MazePayload={engine:"maze",version:1,seed,settings:s,cells,entrance,exit},answer:MazeAnswer={path};
 const errors=validateMaze(data,answer);if(errors.length)throw Error("Invalid generated maze: "+errors.join("; "));
 const score=Math.min(100,Math.round((rows*columns/1600)*75+path.length/(rows*columns)*25));
 return {data,answer,difficultyScore:{score,label:rows<=10?"Easy":rows<=18?"Medium":"Hard",breakdown:{rows,columns,pathLength:path.length}},qualityScore:100};
}
