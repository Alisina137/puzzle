"use client";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { useRemote } from "@/components/projects/workspace";
import { BookOpen, Plus, ArrowRight, RefreshCw, Puzzle, LibraryBig, Factory } from "lucide-react";
import Link from "next/link";
import {WorkspaceSkeleton} from "@/components/ui/WorkspaceFeedback";


type Project={id:string;title:string;theme:string;status:string;puzzleCount:number;updatedAt:string;_count:{bookPuzzles:number}};
type Summary={activeProjects:number;needsReview:number;activeJobs:number;recent:Project[];recentJobs:Project[]};

export default function DashboardPage(){
  const {data,loading,error,refresh}=useRemote<Summary>("/api/dashboard");
  return <DashboardLayout><div className="space-y-6">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-[28px] font-semibold leading-9">Dashboard</h1><p className="mt-1 text-sm text-slate-600">Create, review and export your puzzle products.</p></div>
      <Link href="/projects/new" className="studio-primary inline-flex items-center gap-2"><Plus size={18}/> New book</Link>
    </div>
    {error && <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">{data?"Could not refresh. Showing the last loaded summary.":"Could not load your workspace."}<button className="ml-2 underline" onClick={refresh}>Retry</button></div>}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" aria-busy={loading}>
      {[["Active projects",data?.activeProjects],["Needs review",data?.needsReview],["Generating books",data?.activeJobs]].map(([label,value])=><div key={label} className="studio-panel"><p className="text-sm text-slate-600">{label}</p><p className="mt-2 text-3xl font-semibold tabular-nums">{value??(loading?"…":"—")}</p></div>)}
    </div>
    <section aria-labelledby="recent-title">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 id="recent-title" className="text-xl font-semibold">Recent projects</h2><div className="flex items-center gap-2"><button type="button" aria-label="Refresh dashboard" disabled={loading} onClick={refresh} className="studio-icon-button"><RefreshCw size={18}/></button><Link href="/projects" className="text-sm font-semibold text-indigo-700">View all</Link></div></div>
      {loading&&!data?<WorkspaceSkeleton label="Loading recent projects"/>:data?.recent?.length?<div className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">{data.recent.map(book=><Link key={book.id} href={"/projects/"+encodeURIComponent(book.id)} className="studio-panel flex min-w-0 flex-col gap-3 hover:border-indigo-400"><div className="flex items-center justify-between gap-2"><BookOpen size={24} className="text-indigo-700"/><span className="rounded bg-slate-100 px-2 py-1 text-xs capitalize text-slate-700">{book.status}</span></div><h3 className="break-words font-semibold">{book.title}</h3><p className="break-words text-sm text-slate-600">Puzzle project · {book.theme} · {book._count.bookPuzzles}/{book.puzzleCount} puzzles</p><p className="text-xs text-slate-600">Updated {new Date(book.updatedAt).toLocaleDateString()}</p><span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-indigo-700">Continue <ArrowRight size={16}/></span></Link>)}</div>:data&&!error?<div className="studio-panel text-center"><BookOpen className="mx-auto mb-3 text-slate-500" size={32}/><h3 className="font-semibold">Create your first puzzle book</h3><p className="my-3 text-sm text-slate-600">Choose a puzzle type and configure your first collection.</p><Link href="/projects/new" className="studio-primary inline-block">New book</Link></div>:null}
    </section>
    {data&&<section className="studio-panel"><h2 className="text-xl font-semibold">Generation activity</h2>{data.recentJobs.length?<div className="mt-3 divide-y divide-slate-100">{data.recentJobs.map(job=><Link key={job.id} href={"/projects/"+encodeURIComponent(job.id)} className="flex min-h-12 flex-wrap items-center justify-between gap-2 py-3 text-sm hover:text-indigo-700"><span className="font-medium">{job.title}</span><span className="text-slate-600">{job._count.bookPuzzles}/{job.puzzleCount} · {job.status}</span></Link>)}</div>:<p className="mt-2 text-sm text-slate-600">No books awaiting generation.</p>}</section>}
    <section aria-labelledby="quick-tools"><h2 id="quick-tools" className="mb-3 text-xl font-semibold">Quick tools</h2>
      <div className="grid gap-3 md:grid-cols-3">
        {[
          {href:"/generators",title:"Puzzle Lab",description:"Test a puzzle and inspect its solution.",icon:Puzzle},
          {href:"/library",title:"Content Library",description:"Manage reusable themes and word lists.",icon:LibraryBig},
          {href:"/production",title:"Production",description:"Run recipes and assemble ready files.",icon:Factory},
        ].map(({href,title,description,icon:Icon})=><Link key={href} href={href} className="studio-panel studio-tool-card">
          <Icon size={22} aria-hidden="true" className="text-indigo-700"/>
          <span className="font-semibold">{title}</span><span className="text-sm text-slate-600">{description}</span>
        </Link>)}
      </div>
    </section>
  </div></DashboardLayout>;
}
