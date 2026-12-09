import {z} from "zod";
export const mazeSettingsSchema=z.object({rows:z.number().int().min(5).max(40),cols:z.number().int().min(5).max(40),orientation:z.enum(["horizontal","vertical"]),markers:z.boolean()}).strict();
export type MazeSettings=z.infer<typeof mazeSettingsSchema>;
export type Cell=[number,number];
export type MazePayload={engine:"maze";version:1;seed:number;settings:MazeSettings;walls:number[][];start:Cell;finish:Cell};
export type MazeAnswer={path:Cell[]};
const directions=[[0,-1,8,2],[-1,0,1,4],[0,1,2,8],[1,0,4,1]] as const;
export const mazePreset=(difficulty:string):MazeSettings=>{const n=difficulty==="Easy"?8:difficulty==="Hard"||difficulty==="Expert"?25:15;return {rows:n,cols:n,orientation:"vertical",markers:true}};
export function mazeIdentity(data:MazePayload){return JSON.stringify(["maze",data.settings.rows,data.settings.cols,data.walls,data.start,data.finish]);}
function rng(seed:number){let a=seed|0;return()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return ((t^(t>>>14))>>>0)/4294967296;};}
function boundary(p:MazePayload){return p.settings.orientation==="vertical"?[1,4]:[8,2];}
const equal=(a:Cell,b:Cell)=>a[0]===b[0]&&a[1]===b[1];
const cellIn=(a:unknown,r:number,c:number):a is Cell=>Array.isArray(a)&&a.length===2&&Number.isInteger(a[0])&&Number.isInteger(a[1])&&a[0]>=0&&a[0]<r&&a[1]>=0&&a[1]<c;
// Independent breadth-first traversal also counts edges and verifies wall reciprocity.
export function solveMaze(value:unknown):{errors:string[];path:Cell[];metrics:{pathLength:number;decisions:number;deadEnds:number;maxDeadEndDepth:number}}{
 const p=value as MazePayload|null,empty={pathLength:0,decisions:0,deadEnds:0,maxDeadEndDepth:0};
 const fail=(message:string)=>({errors:[message],path:[] as Cell[],metrics:empty});
 if(!p||p.engine!=="maze"||p.version!==1||!Number.isInteger(p.seed)||p.seed< -2147483648||p.seed>2147483647||!mazeSettingsSchema.safeParse(p.settings).success)return fail("Invalid maze payload");
 const {rows:r,cols:c}=p.settings;
 if(!Array.isArray(p.walls)||p.walls.length!==r||p.walls.some(row=>!Array.isArray(row)||row.length!==c||row.some(n=>!Number.isInteger(n)||n<0||n>15)))return fail("Invalid wall masks");
 if(!cellIn(p.start,r,c)||!cellIn(p.finish,r,c)||equal(p.start,p.finish))return fail("Invalid endpoints");
 if(p.settings.orientation==="vertical"?(p.start[0]!==0||p.finish[0]!==r-1):(p.start[1]!==0||p.finish[1]!==c-1))return fail("Endpoints must be on opposing edges");
 const [entry,exit]=boundary(p);const adj:number[][]=Array.from({length:r*c},()=>[]);let openings=0;
 for(let y=0;y<r;y++)for(let x=0;x<c;x++)for(const [dy,dx,bit,opposite] of directions){const ny=y+dy,nx=x+dx,open=!(p.walls[y][x]&bit);if(ny<0||ny>=r||nx<0||nx>=c){const expected=equal([y,x],p.start)&&bit===entry||equal([y,x],p.finish)&&bit===exit;if(open!==expected)return fail("Incorrect boundary opening");if(open)openings++;}else{if(open!==!(p.walls[ny][nx]&opposite))return fail("Asymmetric walls");if(open)adj[y*c+x].push(ny*c+nx);}}
 if(openings!==2||adj.reduce((n,a)=>n+a.length,0)!==2*(r*c-1))return fail("Maze is not a spanning tree");
 const start=p.start[0]*c+p.start[1],end=p.finish[0]*c+p.finish[1],parent=new Int32Array(r*c).fill(-1),queue=[start];parent[start]=start;
 for(let i=0;i<queue.length;i++)for(const n of adj[queue[i]])if(parent[n]<0){parent[n]=queue[i];queue.push(n);}
 if(queue.length!==r*c)return fail("Disconnected maze");
 const route:number[]=[];for(let n=end;;n=parent[n]){route.push(n);if(n===start)break;}route.reverse();
 const routeSet=new Set(route),distance=new Int32Array(r*c).fill(-1),branches=[...route];for(const n of route)distance[n]=0;let maxDepth=0;
 for(let i=0;i<branches.length;i++)for(const n of adj[branches[i]])if(distance[n]<0){distance[n]=distance[branches[i]]+1;maxDepth=Math.max(maxDepth,distance[n]);branches.push(n);}
 return {errors:[],path:route.map(n=>[Math.floor(n/c),n%c] as Cell),metrics:{pathLength:route.length,decisions:route.filter(n=>adj[n].some(k=>!routeSet.has(k))).length,deadEnds:adj.filter(a=>a.length===1).length,maxDeadEndDepth:maxDepth}};
}
export function validateMaze(data:unknown,answer:unknown):string[]{const solved=solveMaze(data);if(solved.errors.length)return solved.errors;const path=(answer as MazeAnswer|null)?.path;if(!Array.isArray(path)||path.length!==solved.path.length||path.some((p,i)=>!Array.isArray(p)||p.length!==2||!equal(p,solved.path[i])))return ["Answer does not follow the unique open route"];return [];}
export function generateMaze(input:MazeSettings,_resource:null,seed:number){
 const settings=mazeSettingsSchema.parse(input);if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Invalid seed");const {rows,cols}=settings,random=rng(seed),walls=Array.from({length:rows},()=>Array(cols).fill(15) as number[]);
 const start:Cell=settings.orientation==="vertical"?[0,Math.floor(random()*cols)]:[Math.floor(random()*rows),0];
 const finish:Cell=settings.orientation==="vertical"?[rows-1,Math.floor(random()*cols)]:[Math.floor(random()*rows),cols-1];
 const seen=new Set<number>([start[0]*cols+start[1]]),stack:Cell[]=[start];
 while(stack.length){const [r,c]=stack[stack.length-1],options=directions.filter(([dy,dx])=>cellIn([r+dy,c+dx],rows,cols)&&!seen.has((r+dy)*cols+c+dx));if(!options.length){stack.pop();continue;}const [dy,dx,bit,opposite]=options[Math.floor(random()*options.length)],ny=r+dy,nx=c+dx;walls[r][c]&=~bit;walls[ny][nx]&=~opposite;seen.add(ny*cols+nx);stack.push([ny,nx]);}
 const data:MazePayload={engine:"maze",version:1,seed,settings,walls,start,finish};const [entry,exit]=boundary(data);walls[start[0]][start[1]]&=~entry;walls[finish[0]][finish[1]]&=~exit;
 const solved=solveMaze(data);if(solved.errors.length)throw Error("Generated maze failed independent verification");const metrics=solved.metrics;
 const score=Math.min(100,Math.round(Math.sqrt(rows*cols)*2.4+metrics.pathLength/(rows*cols)*20+metrics.decisions/(rows*cols)*15+Math.min(12,metrics.maxDeadEndDepth/4)));
 return {data,answer:{path:solved.path} satisfies MazeAnswer,qualityScore:100,difficultyScore:{score,label:score<35?"Easy":score<65?"Medium":"Hard",breakdown:metrics}};
}
export function mazeSegments(p:MazePayload){const segments:[number,number,number,number][]=[];for(let r=0;r<p.settings.rows;r++)for(let c=0;c<p.settings.cols;c++){const m=p.walls[r][c];if(m&1)segments.push([c,r,c+1,r]);if(m&8)segments.push([c,r,c,r+1]);if(r===p.settings.rows-1&&m&4)segments.push([c,r+1,c+1,r+1]);if(c===p.settings.cols-1&&m&2)segments.push([c+1,r,c+1,r+1]);}return segments;}
