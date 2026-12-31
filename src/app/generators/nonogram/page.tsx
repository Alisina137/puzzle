"use client";
import {LabTools} from "@/components/engines/LabSession";
import {useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {NonogramView,NonogramSettingsFields} from "@/components/engines/Nonogram";
import {nonogramPreset,nonogramSettingsSchema,type NonogramSettings,type NonogramPayload,type NonogramAnswer} from "@/lib/engines/nonogram";
type Preview={seed:number;data:NonogramPayload;answer:NonogramAnswer;difficultyScore:{score:number;label:string}};
export default function NonogramLab(){
 const router=useRouter(),[settings,setSettings]=useState<NonogramSettings>(nonogramPreset("Easy"));
 const [seed,setSeed]=useState(12345),[preview,setPreview]=useState<Preview|null>(null),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function generate(){
  setBusy(true);setPreview(null);setError("");setShow(false);
  try{const checked=nonogramSettingsSchema.safeParse(settings);if(!checked.success)throw Error(checked.error.issues.map(x=>x.message).join("; "));
   if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Invalid signed seed");
   const response=await fetch("/api/generators/nonogram/preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({settings,seed})});
   const json=await response.json().catch(()=>null);if(!response.ok)throw Error(json?.error||"Unable to generate Nonogram");
   setPreview(json as Preview);
  }catch(e){setError(e instanceof Error?e.message:"Nonogram preview failed");}finally{setBusy(false);}
 }
 function create(){if(!preview)return;try{sessionStorage.setItem("studio-nonogram-config",JSON.stringify({settings,seed}))}catch{setError("Unable to save Nonogram settings in browser session");return;}router.push("/projects/new?engine=nonogram");}
 return <DashboardLayout><div className="space-y-5">
 <Link href="/generators" className="text-sm font-semibold text-indigo-700">Back to Puzzle Lab</Link>
 <header><h1 className="text-[28px] font-semibold">Nonogram Puzzle Engine</h1><LabTools engine="nonogram"/><p className="text-sm text-slate-600">Shade cells to match consecutive runs in every row and column. Leave at least one blank between adjacent runs.</p></header>
 <div className="grid items-start gap-4 lg:grid-cols-[minmax(290px,350px)_minmax(0,1fr)]"><section className="studio-panel space-y-4"><h2 className="font-semibold">Configure Nonogram</h2>
 <label className="block text-sm">Difficulty preset<select aria-label="Difficulty preset" className="studio-field mt-1" value={settings.difficulty} onChange={e=>{const difficulty=e.target.value as NonogramSettings["difficulty"];setSettings(v=>({...v,difficulty}));setPreview(null);}}>{["Easy","Medium","Hard","Expert"].map(x=><option key={x}>{x}</option>)}</select></label>
 <NonogramSettingsFields value={settings} change={v=>{setSettings(v);setPreview(null);}}/>
 <label className="block text-sm">Seed<input type="number" aria-label="Seed" min={-2147483648} max={2147483647} className="studio-field mt-1" value={seed} onChange={e=>{setSeed(Number(e.target.value));setPreview(null);}}/></label>
 <div className="flex flex-wrap gap-2"><button className="studio-secondary" onClick={()=>{setSeed(Math.floor(Math.random()*2147483647));setPreview(null);}}>New seed</button><button className="studio-primary" disabled={busy} onClick={()=>void generate()}>{busy?"Generating…":"Generate preview"}</button></div>
 <button className="studio-secondary" disabled={busy||!preview} onClick={create}>Create Nonogram project</button>
 <p className="text-xs text-slate-600">Every puzzle has one verified solution. Difficulty presets adjust picture density, not externally calibrated human difficulty.</p>
 </section>
 <section className="studio-panel space-y-4"><div className="flex justify-between items-center gap-2"><h2 className="font-semibold">Verified preview</h2><button className="studio-secondary" disabled={!preview} onClick={()=>setShow(v=>!v)}>{show?"Hide solution":"Show solution"}</button></div>
 {error&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
 {busy&&<p role="status">Constructing clues and verifying unique solution…</p>}
 {preview?<><NonogramView data={preview.data} answer={preview.answer} showAnswer={show}/><p className="text-sm text-slate-600">Filled cells: {preview.data.difficultyEvidence.filled} · Solver nodes: {preview.data.difficultyEvidence.solverNodes}</p></>:<p className="text-sm text-slate-600">Configure a board to preview the Nonogram clues and verified answer.</p>}
 </section></div></div></DashboardLayout>;
}
