"use client";
import {useState} from "react";
import Link from "next/link";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {useRemote,Problem,Tabs,Pager} from "@/components/projects/workspace";
import {WorkspaceSkeleton} from "@/components/ui/WorkspaceFeedback";
import {useDebounce} from "@/hooks/useDebounce";
type Row={id:string;bookId:string;title?:string;revision?:string;format:string;status:string;createdAt:string;filesize?:number;pageCount?:number;url?:string};
const tabs=[{id:"all",label:"All"},{id:"ready",label:"Ready"},{id:"failed",label:"Failed"}];
export default function Exports(){
 const [tab,setTab]=useState("all"),[search,setSearch]=useState(""),[format,setFormat]=useState(""),[page,setPage]=useState(1);
 const term=useDebounce(search,300),q=new URLSearchParams({status:tab,search:term,format,page:String(page)});
 const r=useRemote<{data:Row[];total:number}>("/api/exports?"+q);
 return <DashboardLayout><div className="space-y-5"><h1 className="text-[28px] font-semibold">Exports</h1><p className="text-sm text-slate-600">PDF and cover history. <Link href="/production" className="text-indigo-700 underline">Open production bundles</Link>. Create new exports from a project.</p>
 <Tabs items={tabs} tab={tab} choose={v=>{setTab(v);setPage(1)}}/>
 <div className="studio-panel flex flex-wrap gap-3"><label className="flex-1 text-sm">Search project<input className="studio-field" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label><label className="text-sm">Format<select className="studio-field" value={format} onChange={e=>{setFormat(e.target.value);setPage(1)}}><option value="">All</option><option value="studio-pdf">Studio PDF</option><option value="pdf">Legacy PDF</option><option value="cover-asset">Cover assets</option></select></label><button className="studio-secondary self-end" onClick={r.refresh}>Refresh</button></div>
 <Problem error={r.error} retry={r.refresh} stale={!!r.data}/>{r.loading&&!r.data&&<WorkspaceSkeleton kind="rows" label="Loading exports"/>}
 <div className="space-y-3">{r.data?.data.map(x=><article key={x.id} className="studio-panel flex flex-wrap justify-between gap-3 items-center"><div className="min-w-0"><h2 className="font-medium">{x.title||"Legacy export"}</h2><p className="text-sm text-slate-600">{x.format} · {x.status} · {x.pageCount?x.pageCount+" pages · ":""}{new Date(x.createdAt).toLocaleString()}</p>{x.revision&&<p className="text-xs text-slate-500">Revision {new Date(x.revision).toLocaleString()}</p>}</div><Link className="studio-secondary" href={"/exports/"+x.id}>Details</Link></article>)}</div>
 {r.data&&!r.data.data.length&&!r.error&&<p className="studio-panel text-center text-sm">No matching exports.</p>}
 {r.data&&<Pager page={page} total={r.data.total} setPage={setPage}/>}</div></DashboardLayout>
}
