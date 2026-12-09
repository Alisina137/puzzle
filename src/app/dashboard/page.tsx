"use client";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { useAuth } from "@/hooks/useAuth";
import { BookOpen, Plus, ArrowRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

type Project={id:string;title:string;theme:string;status:string;puzzleCount:number;updatedAt:string;_count:{bookPuzzles:number}};
type Summary={activeProjects:number;needsReview:number;activeJobs:number;recent:Project[];recentJobs:Project[]};

export default function DashboardPage(){
  const {isAuthenticated,user}=useAuth();
  const [entry,setEntry]=useState<{owner:string;summary:Summary}|null>(null);
  const data=entry?.owner===user?.id?entry?.summary??null:null;
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState(false);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    if(!isAuthenticated||!user?.id){setEntry(null);return;}
    const controller=new AbortController();
    setLoading(true);setError(false);
    fetch("/api/dashboard",{cache:"no-store",signal:AbortSignal.any([controller.signal,AbortSignal.timeout(65000)])}).then(async response=>{
      if(!response.ok)throw new Error("Summary unavailable");
      const summary:Summary=await response.json();
      if(!controller.signal.aborted)setEntry({owner:user.id,summary});
    }).catch(()=>{if(!controller.signal.aborted)setError(true);}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[isAuthenticated,user?.id,revision]);
  return <DashboardLayout><div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-[28px] font-semibold leading-9">Dashboard</h1><p className="mt-1 text-sm text-slate-600">Create, review and export your puzzle products.</p></div>
      <Link href="/projects/new" className="studio-primary inline-flex items-center gap-2"><Plus size={18}/> New book</Link>
    </div>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{data?"Could not refresh. Showing the last loaded summary.":"Could not load your workspace."}<button className="ml-2 underline" onClick={()=>setRevision(n=>n+1)}>Retry</button></div>}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-busy={loading}>
      {[["Active projects",data?.activeProjects],["Generation needs attention",data?.needsReview],["Books awaiting generation",data?.activeJobs]].map(([label,value])=><div key={label} className="studio-panel"><p className="text-sm text-slate-600">{label}</p><p className="mt-2 text-3xl font-semibold tabular-nums">{value??(loading?"…":"—")}</p></div>)}
    </div>
    <section aria-labelledby="recent-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 id="recent-title" className="text-xl font-semibold">Recent projects</h2><div className="flex items-center gap-2"><button type="button" aria-label="Refresh dashboard" disabled={loading} onClick={()=>setRevision(n=>n+1)} className="studio-icon-button"><RefreshCw size={18}/></button><Link href="/projects" className="text-sm font-semibold text-indigo-700">View all</Link></div></div>
      {loading&&!data?<div role="status" className="studio-panel text-slate-600">Loading projects…</div>:data?.recent?.length?<div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">{data.recent.map(book=><Link key={book.id} href={"/projects/"+encodeURIComponent(book.id)} className="studio-panel flex min-w-0 flex-col gap-3 hover:border-indigo-400"><div className="flex items-center justify-between gap-2"><BookOpen size={24} className="text-indigo-700"/><span className="rounded bg-slate-100 px-2 py-1 text-xs capitalize text-slate-700">{book.status}</span></div><h3 className="break-words font-semibold">{book.title}</h3><p className="break-words text-sm text-slate-600">Word Search · {book.theme} · {book._count.bookPuzzles}/{book.puzzleCount} puzzles</p><p className="text-xs text-slate-600">Updated {new Date(book.updatedAt).toLocaleDateString()}</p><span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-indigo-700">Continue <ArrowRight size={16}/></span></Link>)}</div>:data&&!error?<div className="studio-panel text-center"><BookOpen className="mx-auto mb-3 text-slate-500" size={32}/><h3 className="font-semibold">Create your first puzzle book</h3><p className="my-3 text-sm text-slate-600">Choose a theme and generate a Word Search collection.</p><Link href="/projects/new" className="studio-primary inline-block">New book</Link></div>:null}
    </section>
    {data&&<section className="studio-panel"><h2 className="text-xl font-semibold">Generation activity</h2>{data.recentJobs.length?<div className="mt-3 divide-y divide-slate-100">{data.recentJobs.map(job=><Link key={job.id} href={"/projects/"+encodeURIComponent(job.id)} className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-3 text-sm hover:text-indigo-700"><span className="font-medium">{job.title}</span><span className="text-slate-600">{job._count.bookPuzzles}/{job.puzzleCount} · {job.status}</span></Link>)}</div>:<p className="mt-2 text-sm text-slate-600">No books awaiting generation.</p>}</section>}
    <section className="studio-panel"><h2 className="text-xl font-semibold">Word Search</h2><p className="my-2 text-sm text-slate-600">Generate themed letter grids, review their answers and export your book.</p><Link href="/projects/new" className="text-sm font-semibold text-indigo-700">Create a Word Search book</Link></section>
  </div></DashboardLayout>;
}
