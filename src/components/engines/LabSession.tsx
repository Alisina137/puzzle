"use client";
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import {RotateCcw,ClipboardCheck} from "lucide-react";
import {labGuidance,type LabSlug} from "@/lib/lab-guidance";

const ResetContext=createContext<(()=>void)|null>(null);
/** Remount only the active lab after explicit confirmation; never writes data. */
export function LabSession({children}:{children:ReactNode}){
 const [version,setVersion]=useState(0),root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!version)return;
  const heading=root.current?.querySelector("h1");
  if(heading){heading.setAttribute("tabindex","-1");heading.focus();}
 },[version]);
 return <ResetContext.Provider value={()=>setVersion(v=>v+1)}><div ref={root}><div key={version}>{children}</div></div></ResetContext.Provider>;
}
export function LabTools({engine}:{engine:LabSlug}){
 const reset=useContext(ResetContext),[confirm,setConfirm]=useState(false);
 const button=useRef<HTMLButtonElement>(null);
 return <section className="studio-panel space-y-2" aria-label="Lab guidance">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <span className="flex items-center gap-2 text-sm font-semibold"><ClipboardCheck size={17} aria-hidden="true"/> Editorial review</span>
   {reset&&<button ref={button} type="button" className="studio-secondary inline-flex items-center gap-2" onClick={()=>setConfirm(true)}><RotateCcw size={15} aria-hidden="true"/> Reset lab</button>}
  </div>
  <p className="text-sm text-slate-600">{labGuidance[engine].review}</p>
  <p className="text-xs text-slate-600">Generate a preview to inspect the puzzle, then use the solution toggle where available. Automated validation does not replace a print review.</p>
  {confirm&&<div role="alert" className="rounded-lg border border-slate-300 p-3 text-sm">
   <p>Reset this lab to its defaults? Unsaved settings and the current preview will be cleared. Saved projects are unchanged.</p>
   <div className="mt-2 flex flex-wrap gap-2">
    <button type="button" className="studio-primary" onClick={()=>reset?.()}>Confirm reset</button>
    <button type="button" className="studio-secondary" onClick={()=>{setConfirm(false);button.current?.focus();}}>Cancel</button>
   </div>
  </div>}
 </section>;
}
