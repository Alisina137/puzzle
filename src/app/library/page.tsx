"use client";
import {useState} from "react";
import Link from "next/link";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {useRemote,Problem,Tabs,useQueryTab,Empty,Pager} from "@/components/projects/workspace";
import {WorkspaceSkeleton} from "@/components/ui/WorkspaceFeedback";
import {useDebounce} from "@/hooks/useDebounce";
type Item={id:string;name:string;kind:string;count:number;revision?:number;rights:boolean;category?:string;locale?:string;date?:string};
const tabs=[{id:"themes",label:"Themes"},{id:"word-lists",label:"Word Lists"}],ids=tabs.map(x=>x.id);
export default function Library(){
 const [tab,choose]=useQueryTab("themes",ids),[search,setSearch]=useState(""),[source,setSource]=useState("all"),[sort,setSort]=useState("updated"),[archived,setArchived]=useState(false),[page,setPage]=useState(1);
 const term=useDebounce(search,300),q=new URLSearchParams({kind:tab,search:term,source,sort,archived:String(archived),page:String(page)});
 const r=useRemote<{items:Item[];system:Item[];total:number}>("/api/library?"+q);
 const system=(r.data?.system??[]).filter(x=>x.kind===tab&&x.name.toLowerCase().includes(term.toLowerCase())).map(x=>({...x,id:"system-"+x.id}));
 const rows=[...(r.data?.items??[]),...system];
 return <DashboardLayout><div className="space-y-5">
  <header className="flex flex-wrap justify-between gap-2"><div><h1 className="text-[28px] font-semibold">Content Library</h1><p className="text-sm text-slate-600">Private word lists, themes and immutable resource revisions.</p></div><Link href={"/library/"+tab+"/new"} className="studio-primary">New {tab==="themes"?"theme":"word list"}</Link></header>
  <Link href="/library/visual-assets" className="studio-secondary inline-flex">Visual Assets</Link>
  <Tabs items={tabs} tab={tab} choose={v=>{choose(v);setPage(1)}}/>
  <div className="studio-panel flex flex-wrap items-end gap-3">
   <label className="flex-1 text-sm">Search<input className="studio-field mt-1" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}}/></label>
   <label className="text-sm">Source<select className="studio-field mt-1" value={source} onChange={e=>{setSource(e.target.value);setPage(1)}}><option value="all">All</option><option value="mine">My resources</option><option value="system">System</option></select></label>
   <label className="text-sm">Sort<select className="studio-field mt-1" value={sort} onChange={e=>{setSort(e.target.value);setPage(1)}}><option value="updated">Updated</option><option value="name">Name</option></select></label>
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={archived} onChange={e=>{setArchived(e.target.checked);setPage(1)}}/> Archived</label>
  </div>
  <Problem error={r.error} retry={r.refresh} stale={!!r.data}/>
  {r.loading&&!r.data?<WorkspaceSkeleton kind="table" label="Loading library"/>:r.data&&<>
   {!rows.length&&<Empty title="No matching resources" description="Create a private resource or change filters."/>}
   {!!rows.length&&<div className="studio-panel overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-slate-600"><tr>{["Name","Source","Words","Revision","Rights","Action"].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead>
    <tbody>{rows.map(x=><tr key={x.id} className="border-t"><td className="p-3 font-medium">{x.name}<span className="block text-xs text-slate-500">{x.category||"General"} · English</span></td><td className="p-3">{x.id.startsWith("system-")?"System":"Private"}</td><td className="p-3">{x.count}</td><td className="p-3">{x.revision??1}</td><td className="p-3">{x.rights?"Recorded":"Review needed"}</td><td className="p-3"><Link className="text-indigo-700 font-medium" href={"/library/"+tab+"/"+encodeURIComponent(x.id)}>Open</Link></td></tr>)}</tbody></table></div>}
   {source!=="system"&&<Pager page={page} total={r.data.total} setPage={setPage}/>}
  </>}
  <Link href="/generators/word-search" className="text-sm text-indigo-700 font-medium">Open Word Search Lab</Link>
 </div></DashboardLayout>
}
