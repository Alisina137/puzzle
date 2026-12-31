"use client";
import {useEffect,useId,useRef} from "react";

export type FormIssue={path:readonly (string|number)[];message:string};
export function issueTarget(path:readonly (string|number)[]){
  const root=String(path[0]??"");
  if(root==="title")return "project-title";
  if(root==="puzzleCount")return "project-count";
  if(root==="productType")return "project-type";
  if(root==="targetAudience")return "project-audience";
  if(root==="theme")return "project-theme";
  if(root==="difficultyLevel")return "project-difficulty";
  if(root==="layout"||root==="composer")return "project-layout";
  if(root==="engine")return "project-engine";
  if(root==="mix")return "project-sections";
  return null;
}
export function FormIssues({issues,onNavigate}:{issues:readonly FormIssue[];onNavigate?:(path:readonly (string|number)[])=>void}){
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(issues.length)ref.current?.focus()},[issues]);
  if(!issues.length)return null;
  return <div ref={ref} tabIndex={-1} role="alert" className="studio-issue-summary">
    <h2 className="font-semibold">Check these fields before saving</h2>
    <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{issues.map((issue,i)=>{
      const target=issueTarget(issue.path);
      return <li key={i}>{target?<a href={"#"+target} onClick={e=>{
        e.preventDefault();onNavigate?.(issue.path);
        requestAnimationFrame(()=>{const targetEl=document.getElementById(target);targetEl?.focus();targetEl?.scrollIntoView({block:"nearest"});});
      }}>{issue.message}</a>:issue.message}</li>;
    })}</ul>
  </div>;
}
export function WorkspaceSkeleton({kind="cards",label="Loading workspace",count=3}:{kind?:"cards"|"rows"|"table"|"detail";label?:string;count?:number}){
  const n=Math.max(1,Math.min(6,count));
  return <div role="status" aria-label={label} className="studio-skeleton" aria-busy="true">
    <div className="studio-loading studio-loading-compact"><span className="studio-spinner" aria-hidden="true"/><span>{label}…</span></div>
    <div aria-hidden="true" className={kind==="cards"?"grid gap-4 sm:grid-cols-2 2xl:grid-cols-3":"space-y-3"}>
      {Array.from({length:kind==="detail"?1:n},(_,i)=><div key={i} className={"studio-skeleton-item "+(kind==="table"?"studio-skeleton-row":"")}>
        {kind==="table"?<>{[35,18,20,14].map((w,j)=><span key={j} className="studio-skeleton-line" style={{width:w+"%"}}/>)}</>:
        kind==="rows"?<><span className="studio-skeleton-line w-2/5"/><span className="studio-skeleton-line mt-3 w-3/5"/></>:
        <><span className="studio-skeleton-line w-1/2"/><span className="studio-skeleton-line mt-3 w-4/5"/><span className="studio-skeleton-line mt-3 w-2/3"/><span className="studio-skeleton-line mt-5 w-1/3"/></>}
      </div>)}
    </div>
  </div>;
}

// Native modal keeps focus inside, supports Escape, and restores focus to the opener.
export function StudioDialog({open,title,children,onClose}:{open:boolean;title:string;children:React.ReactNode;onClose:()=>void}){
  const ref=useRef<HTMLDialogElement>(null),opener=useRef<HTMLElement|null>(null),titleId=useId();
  useEffect(()=>{
    const dialog=ref.current;if(!dialog)return;
    if(open&&!dialog.open){opener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;dialog.showModal();}
    if(!open&&dialog.open){dialog.close();opener.current?.focus();}
  },[open]);
  useEffect(()=>()=>{opener.current?.focus()},[]);
  return <dialog ref={ref} aria-labelledby={titleId} className="studio-dialog" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="space-y-4"><h2 id={titleId} className="text-lg font-semibold">{title}</h2>{children}</div>
  </dialog>;
}

export function useUnsavedChanges(dirty:boolean){
  useEffect(()=>{
    if(!dirty)return;
    const before=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};
    const click=(e:MouseEvent)=>{
      if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      const a=e.target instanceof Element?e.target.closest("a[href]"):null;
      if(!(a instanceof HTMLAnchorElement)||a.target||a.hasAttribute("download"))return;
      const next=new URL(a.href,location.href);
      if(next.origin!==location.origin||next.pathname===location.pathname)return;
      if(!window.confirm("Leave this page? Your unsaved changes may be lost.")){e.preventDefault();e.stopPropagation();}
    };
    window.addEventListener("beforeunload",before);document.addEventListener("click",click,true);
    return()=>{window.removeEventListener("beforeunload",before);document.removeEventListener("click",click,true);};
  },[dirty]);
}
