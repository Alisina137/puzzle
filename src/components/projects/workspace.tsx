"use client";
import {useEffect,useState,useCallback} from "react";
import Link from "next/link";
import {useQuery, useQueryClient} from "@tanstack/react-query";
import {useSession} from "next-auth/react";
import {studioQueryKey, workspaceFetch} from "@/lib/studio-query-policy";
import {useConnectionStatus} from "@/hooks/useConnectionStatus";

export class WorkspaceRequestError extends Error {
 constructor(message:string,public status:number,public code?:string){super(message);this.name="WorkspaceRequestError";}
}
export async function jsonRequest<T>(url:string,init?:RequestInit):Promise<T>{
 const response=await workspaceFetch(url,{cache:"no-store",...init,headers:{...(init?.body?{"Content-Type":"application/json"}:{}),...init?.headers},signal:init?.signal??AbortSignal.timeout(65000)});
 const data=await response.json().catch(()=>null);
 if(!response.ok||data?.success===false)throw new WorkspaceRequestError(typeof data?.error==="string"?data.error:"Request failed; retry",response.status,typeof data?.code==="string"?data.code:undefined);
 if(data===null)throw new WorkspaceRequestError("The server returned an unreadable response. Retry.",response.status);
 return data as T;
}

// Release the deadline timer and abort listener after every read.
export function readDeadline(signal:AbortSignal,ms:number){
 const controller=new AbortController(),abort=()=>controller.abort(signal.reason);
 if(signal.aborted)abort();else signal.addEventListener("abort",abort,{once:true});
 const timer=setTimeout(()=>controller.abort(new Error("Request timed out. Retry.")),ms);
 return {signal:controller.signal,dispose:()=>{clearTimeout(timer);signal.removeEventListener("abort",abort);}};
}

export function useRemote<T>(url:string,interval=0){
 const online=useConnectionStatus();
 const {data:session,status}=useSession();
 const owner=status==="authenticated"?session?.user?.id??null:null;
 const client=useQueryClient();
 const key=studioQueryKey(owner,url);
 const query=useQuery({
   queryKey:key,
   enabled:!!owner&&online,
   networkMode:"always",
   queryFn:async({signal})=>{
     const deadline=readDeadline(signal,25000);
     try{return await jsonRequest<T>(url,{signal:deadline.signal});}finally{deadline.dispose();}
   },
   refetchInterval:interval||false,
   refetchIntervalInBackground:false,
 });
 const refresh=useCallback(()=>{if(owner)void query.refetch();},[owner,query.refetch]);
 const setData=useCallback((value:T|((old:T|null)=>T|null))=>{
   if(owner)client.setQueryData<T>(studioQueryKey(owner,url),old=>{
     const next=typeof value==="function"?(value as (old:T|null)=>T|null)(old??null):value;
     return next??undefined;
   });
 },[client,owner,url]);
 return {data:query.data??null,loading:status==="loading"|| (!!owner&&query.isPending&&online),error:!online&&owner&&!query.data?"You are offline. Connect and retry to load this workspace.":query.error instanceof Error?query.error.message:query.error?"Request failed":"",offline:!online,refresh,setData};
}
export function Problem({error,retry,stale=false}:{error:string;retry?:()=>void;stale?:boolean}){return error?<div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}{stale?" Showing last loaded data.":""}{retry&&<button type="button" className="ml-2 underline" onClick={retry}>Retry</button>}</div>:null;}
export function Pager({page,total,setPage}:{page:number;total:number;setPage:(n:number)=>void}){return <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{total} results · Page {page} of {Math.max(1,Math.ceil(total/20))}</span><div className="flex gap-2"><button className="studio-secondary" disabled={page<=1} onClick={()=>setPage(page-1)}>Previous</button><button className="studio-secondary" disabled={page*20>=total} onClick={()=>setPage(page+1)}>Next</button></div></div>}
export function Progress({done,total}:{done:number;total:number}){return <div className="min-w-0"><progress aria-label="Generation progress" max={Math.max(1,total)} value={Math.min(done,Math.max(1,total))} className="block h-2 w-full accent-indigo-700"/><span className="mt-1 block text-xs text-slate-600">{done}/{total} puzzles</span></div>}
export function Empty({title,description,href,label}:{title:string;description:string;href?:string;label?:string}){return <div className="studio-panel py-10 text-center"><h2 className="font-semibold">{title}</h2><p className="my-3 text-sm text-slate-600">{description}</p>{href&&<Link className="studio-primary inline-flex" href={href}>{label}</Link>}</div>}
export function useQueryTab(defaultValue:string,allowed:readonly string[]){
 const [tab,setTab]=useState(defaultValue);
 const sync=useCallback(()=>{const v=new URLSearchParams(window.location.search).get("tab");setTab(v&&allowed.includes(v)?v:defaultValue)},[defaultValue,allowed]);
 useEffect(()=>{sync();window.addEventListener("popstate",sync);return()=>window.removeEventListener("popstate",sync)},[sync]);
 function choose(value:string){setTab(value);const url=new URL(window.location.href);url.searchParams.set("tab",value);window.history.pushState(null,"",url);}
 return [tab,choose] as const;
}
export function Tabs({items,tab,choose}:{items:readonly {id:string;label:string}[];tab:string;choose:(id:string)=>void}){return <nav aria-label="Workspace sections" onKeyDown={e=>{
 const keys=["ArrowLeft","ArrowRight","Home","End"];if(!keys.includes(e.key))return;
 const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button"));
 const current=buttons.indexOf(document.activeElement as HTMLButtonElement);if(current<0||!buttons.length)return;
 e.preventDefault();const next=e.key==="Home"?0:e.key==="End"?buttons.length-1:(current+(e.key==="ArrowRight"?1:-1)+buttons.length)%buttons.length;
 buttons[next].focus();choose(items[next].id);
 }} className="studio-section-nav flex flex-wrap gap-1 border-b border-slate-200">{items.map(x=><button key={x.id} type="button" aria-current={tab===x.id?"page":undefined} className={"min-h-11 border-b-2 px-4 py-2 text-sm font-medium "+(tab===x.id?"border-indigo-700 text-indigo-700":"border-transparent text-slate-600 hover:text-slate-900")} onClick={()=>choose(x.id)}>{x.label}</button>)}</nav>}
