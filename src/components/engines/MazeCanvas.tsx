"use client";
import type {MazePayload,MazeAnswer} from "@/lib/engines/maze";
export function MazeCanvas({data,answer,showSolution=false,size=480}:{data:MazePayload;answer?:MazeAnswer|null;showSolution?:boolean;size?:number}){
 const {rows,columns}=data.settings,unit=12,w=columns*unit,h=rows*unit;
 const walls:string[]=[];
 for(let r=0;r<rows;r++)for(let c=0;c<columns;c++){
  const x=c*unit,y=r*unit,v=data.cells[r][c];
  if(v.north)walls.push("M"+x+" "+y+"h"+unit);
  if(v.west)walls.push("M"+x+" "+y+"v"+unit);
  if(r===rows-1&&v.south)walls.push("M"+x+" "+(y+unit)+"h"+unit);
  if(c===columns-1&&v.east)walls.push("M"+(x+unit)+" "+y+"v"+unit);
 }
 const path=showSolution&&answer?.path?.length?answer.path.map((p,i)=>(i?"L":"M")+(p.col+.5)*unit+" "+(p.row+.5)*unit).join(" "):"";
 return <svg role="img" aria-label={showSolution?"Maze with solution":"Maze puzzle, entrance on left and exit on right"} viewBox={[-3,-3,w+6,h+6].join(" ")} width={size} height={size*rows/columns} className="max-w-full bg-white" preserveAspectRatio="xMidYMid meet">
 <path d={walls.join(" ")} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="square"/>
 {path&&<path d={path} fill="none" stroke="#6366f1" strokeWidth={3.2} strokeLinejoin="round" strokeLinecap="round" opacity={.7}/>}
 <circle cx={6} cy={6} r={2.7} fill="#16a34a"/><circle cx={w-6} cy={h-6} r={2.7} fill="#dc2626"/>
 </svg>;
}
