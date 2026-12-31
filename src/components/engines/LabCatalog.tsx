"use client";
import {useState} from "react";
import Link from "next/link";
import Image from "next/image";
import {Search,ArrowRight} from "lucide-react";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {labGuidance,type LabSlug} from "@/lib/lab-guidance";
type Card={slug:LabSlug;label:string;category:string;instructions:string};
export function LabCatalog({engines}:{engines:Card[]}){
 const [search,setSearch]=useState(""),[category,setCategory]=useState("");
 const query=search.trim().toLowerCase();
 const visible=engines.filter(e=>(!category||e.category===category)&&[e.label,e.instructions,labGuidance[e.slug].summary].join(" ").toLowerCase().includes(query));
 return <DashboardLayout><div className="space-y-5">
  <header><h1 className="text-[28px] font-semibold">Puzzle Lab</h1><p className="text-sm text-slate-600">Choose a puzzle type, configure a seed and inspect a verified preview.</p><Link href="/projects/mixed" className="studio-secondary inline-flex mt-3">Create mixed puzzle book</Link></header>
  <div className="studio-panel flex flex-wrap gap-3">
   <label className="flex-1 text-sm"><span className="flex items-center gap-2"><Search size={16} aria-hidden="true"/> Search</span><input className="studio-field mt-1" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a puzzle type"/></label>
   <label className="text-sm">Category<select className="studio-field mt-1" value={category} onChange={e=>setCategory(e.target.value)}><option value="">All types</option>{["Word","Logic","Visual"].map(c=><option key={c}>{c}</option>)}</select></label>
  </div>
  <p className="text-sm text-slate-600" role="status">{visible.length} of {engines.length} puzzle types</p>
  {visible.length?<div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{visible.map(e=>
   <article key={e.slug} className="studio-panel space-y-3">
    <div className="rounded-lg overflow-hidden bg-indigo-50"><Image unoptimized src={"/lab-samples/"+e.slug+".svg"} alt="" width={360} height={240} className="w-full h-36 object-contain"/></div>
    <div className="flex items-center justify-between gap-2 text-xs text-slate-600"><span>{e.category}</span><span>Verified example</span></div>
    <h2 className="font-semibold text-lg">{e.label}</h2>
    <p className="text-sm text-slate-600">{labGuidance[e.slug].summary}</p>
    <Link href={"/generators/"+e.slug} className="studio-secondary inline-flex items-center gap-2" aria-label={"Open "+e.label+" lab"}>Open lab <ArrowRight size={15} aria-hidden="true"/></Link>
   </article>)}</div>:<div className="studio-panel text-center space-y-3"><h2 className="font-semibold">No matching puzzle types</h2><p className="text-sm text-slate-600">Try a different search or category.</p><button type="button" className="studio-secondary" onClick={()=>{setSearch("");setCategory("");}}>Clear filters</button></div>}
 </div></DashboardLayout>;
}
