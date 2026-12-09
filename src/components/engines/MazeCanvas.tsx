"use client";
import {mazeSegments,type MazePayload,type MazeAnswer} from "@/lib/engines/maze";
export function MazeDrawing({data,answer,x=0,y=0,cell=20,line=1}:{data:MazePayload;answer?:MazeAnswer;x?:number;y?:number;cell?:number;line?:number}){
 const point=([r,c]:[number,number])=>[x+(c+.5)*cell,y+(r+.5)*cell];
 const segments=mazeSegments(data);
 return <g>{answer&&<polyline points={answer.path.map(p=>point(p).join(",")).join(" ")} stroke="#555" strokeWidth={cell*.18} strokeDasharray={cell*.25+" "+cell*.14} strokeLinecap="round" fill="none"/>}{segments.map(([x1,y1,x2,y2],i)=><line key={i} x1={x+x1*cell} y1={y+y1*cell} x2={x+x2*cell} y2={y+y2*cell} stroke="black" strokeWidth={line}/>)}{data.settings.markers&&[data.start,data.finish].map((p,i)=><circle key={i} cx={point(p)[0]} cy={point(p)[1]} r={Math.min(2,cell*.12)} fill="black"/>)}</g>
}
export function MazeCanvas({data,answer}:{data:MazePayload;answer?:MazeAnswer}){const {rows,cols,orientation}=data.settings;const c=20,w=cols*c,h=rows*c;return <div className="mx-auto max-w-xl bg-white p-3"><p className="mb-2 text-sm text-slate-700">Start ({orientation==="vertical"?"top":"left"}) → Finish ({orientation==="vertical"?"bottom":"right"})</p><svg role="img" aria-label={answer?"Maze solution":"Maze puzzle"} viewBox={[-4,-4,w+8,h+8].join(" ")} className="w-full"><MazeDrawing data={data} answer={answer} cell={c}/></svg></div>}
