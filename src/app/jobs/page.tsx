"use client";
import {useState} from "react";
import {useDebounce} from "@/hooks/useDebounce";
import Link from "next/link";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {WorkspaceSkeleton} from "@/components/ui/WorkspaceFeedback";
import {Tabs,useQueryTab,useRemote,Pager,Problem,Empty,Progress} from "@/components/projects/workspace";
type Job={id:string;status:string;requestedCount:number;generatedCount:number;validCount:number;rejectedCount:number;createdAt:string;book:{id:string;title:string}};
const tabs=[{id:"active",label:"Active"},{id:"history",label:"History"}],ids=tabs.map(x=>x.id);
export default function JobsPage(){
 const [tab,choose]=useQueryTab("active",ids),[search,setSearch]=useState(""),[page,setPage]=useState(1);
 const debouncedSearch=useDebounce(search,300);
 const q=new URLSearchParams({tab,search:debouncedSearch,page:String(page)}),r=useRemote<{items:Job[];total:number}>("/api/jobs?"+q,tab==="active"?2000:10000);
 return <DashboardLayout><div className="space-y-5"><h1 className="text-[28px] font-semibold">Jobs</h1><p className="text-sm text-slate-600">Track generation, inspect attempts and recover incomplete projects. <Link href="/production" className="text-indigo-700 underline">Production batch progress</Link>.</p><Tabs items={tabs} tab={tab} choose={v=>{choose(v);setPage(1)}}/><div className="flex flex-wrap gap-2"><label className="flex-1 text-sm font-medium">Search by project<input className="studio-field mt-1" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label><button className="studio-secondary self-end" onClick={r.refresh}>Refresh jobs</button></div><Problem error={r.error} retry={r.refresh} stale={!!r.data}/>{r.loading&&!r.data&&<WorkspaceSkeleton kind="rows" label="Loading jobs"/>}{!r.error&&r.data?.items.length===0&&<Empty title={tab==="active"?"No active generation jobs":"No generation history"} description="New generation jobs will appear here. Earlier books without job records are preserved in Projects." href="/projects" label="Open projects"/>}<div className="space-y-3">{r.data?.items.map(j=><article key={j.id} className="studio-panel grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-center"><div><h2 className="font-semibold">{j.book.title}</h2><p className="text-sm text-slate-600">Generation · {new Date(j.createdAt).toLocaleString()}</p><p className="text-xs text-slate-500">{j.status} · {j.validCount} accepted · {j.rejectedCount} rejected attempts</p></div><Progress done={j.generatedCount} total={j.requestedCount}/><Link href={"/jobs/"+encodeURIComponent(j.id)} className="studio-secondary">View job</Link></article>)}</div>{r.data&&<Pager page={page} total={r.data.total} setPage={setPage}/>}</div></DashboardLayout>
}
