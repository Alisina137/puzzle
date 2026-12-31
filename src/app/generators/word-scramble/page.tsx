"use client";
import {LabTools} from "@/components/engines/LabSession";
import {useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {SourceFields} from "@/components/engines/WordSearchControls";
import {WordScrambleSettings,WordScramblePreview} from "@/components/engines/WordScramble";
import {scramblePreset,scrambleSettingsSchema,type ScrambleSettings,type ScramblePayload,type ScrambleAnswer} from "@/lib/engines/word-scramble";
import type {LabConfig} from "@/lib/engines/lab-contract";
type Source=LabConfig["source"];
type Result={seed:number;data:ScramblePayload;answer:ScrambleAnswer;source:string;rightsApproved:boolean;difficulty:{score:number;label:string}};
export default function WordScrambleLab(){
 const router=useRouter();
 const [difficulty,setDifficulty]=useState("Medium"),[settings,setSettings]=useState<ScrambleSettings>(scramblePreset("Medium")),[source,setSource]=useState<Source>({type:"system",id:"animals"}),[seed,setSeed]=useState<number>(12345);
 const [result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[show,setShow]=useState(false),[error,setError]=useState("");
 const changeSettings=(value:ScrambleSettings)=>{setSettings(value);setDifficulty("Custom");setResult(null);setShow(false);};
 async function generate(){
  setBusy(true);setError("");setResult(null);setShow(false);
  try{
   const parsed=scrambleSettingsSchema.safeParse(settings);if(!parsed.success)throw Error(parsed.error.issues.map(i=>i.message).join("; "));
   if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Enter a signed 32-bit integer seed.");
   const response=await fetch("/api/generators/word-scramble/preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({settings,source,seed})});
   const body=await response.json().catch(()=>null);
   if(!response.ok)throw Error(body?.error||"Preview unavailable. Check your connection and retry.");
   setResult(body as Result);
  }catch(e){setError(e instanceof Error?e.message:"Preview failed");}finally{setBusy(false);}
 }
 function createProject(){
  try{sessionStorage.setItem("studio-word-scramble-config",JSON.stringify({settings,source,seed,difficulty}));}catch{setError("Cannot transfer settings. Enable browser session storage and retry.");return;}
  router.push("/projects/new?engine=word-scramble");
 }
 return <DashboardLayout><div className="space-y-5"><Link href="/generators" className="text-sm font-semibold text-indigo-700">Back to Puzzle Lab</Link><div><h1 className="text-[28px] font-semibold">Word Scramble</h1><LabTools engine="word-scramble"/><p className="text-sm text-slate-600">Create deterministic scrambled-word puzzles from a saved list, pasted words, or a built-in theme. Every answer is independently checked.</p></div><div className="grid items-start gap-4 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)]"><section className="studio-panel space-y-4"><h2 className="font-semibold">Configure</h2><label className="block text-sm">Difficulty preset<select aria-label="Difficulty preset" className="studio-field mt-1" value={difficulty} onChange={e=>{const d=e.target.value;setDifficulty(d);if(d!=="Custom")setSettings(scramblePreset(d));setResult(null)}}>{["Easy","Medium","Hard","Expert","Custom"].map(x=><option key={x}>{x}</option>)}</select></label><WordScrambleSettings value={settings} change={changeSettings}/><SourceFields value={source} change={v=>{setSource(v);setResult(null)}}/><label className="block text-sm">Seed<input aria-label="Seed" type="number" min={-2147483648} max={2147483647} value={seed} onChange={e=>{setSeed(Number(e.target.value));setResult(null)}} className="studio-field mt-1"/></label><div className="flex flex-wrap gap-2"><button className="studio-secondary" onClick={()=>{setSeed(Math.floor(Math.random()*2147483647));setResult(null)}}>New seed</button><button className="studio-primary" disabled={busy} onClick={()=>void generate()}>{busy?"Generating…":"Generate preview"}</button></div><button className="studio-secondary" disabled={busy||!result} onClick={createProject}>Create Word Scramble project</button><p className="text-xs text-slate-600">An unreviewed pasted or private resource can be previewed but cannot be exported commercially until you confirm usage rights.</p></section><section className="studio-panel space-y-4"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Verified preview</h2><button className="studio-secondary" disabled={!result} onClick={()=>setShow(v=>!v)}>{show?"Hide answers":"Show answers"}</button></div>{error&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}{busy&&<p role="status" className="text-sm">Creating the word puzzle…</p>}{result?<><div className="max-w-2xl"><WordScramblePreview data={result.data} answer={result.answer} showSolution={show}/></div><p className="text-sm text-slate-600">{result.data.items.length} words · {result.source} · Difficulty score {result.difficulty.score}</p>{!result.rightsApproved&&<p className="text-sm text-amber-800">Resource rights review required before export.</p>}</>:<p className="text-sm text-slate-600">Choose a word source and generate a preview. Incorrect or insufficient word lists are rejected without saving a project.</p>}</section></div></div></DashboardLayout>;
}
