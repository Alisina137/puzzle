"use client";
import {LabTools} from "@/components/engines/LabSession";
import {useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {KakuroView,KakuroSettingsFields} from "@/components/engines/Kakuro";
import {kakuroPreset,kakuroSettingsSchema,type KakuroSettings,type KakuroPayload,type KakuroAnswer} from "@/lib/engines/kakuro";
type Preview={seed:number;data:KakuroPayload;answer:KakuroAnswer;difficultyScore:{score:number;label:string}};
export default function KakuroLab(){
 const router=useRouter(),[settings,setSettings]=useState<KakuroSettings>(kakuroPreset("Easy"));
 const [seed,setSeed]=useState(12345),[preview,setPreview]=useState<Preview|null>(null),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 async function generate(){
  setBusy(true);setPreview(null);setError("");setShow(false);
  try{const checked=kakuroSettingsSchema.safeParse(settings);if(!checked.success)throw Error(checked.error.issues.map(x=>x.message).join("; "));
   if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Invalid signed seed");
   const response=await fetch("/api/generators/kakuro/preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({settings,seed})});
   const json=await response.json().catch(()=>null);if(!response.ok)throw Error(json?.error||"Unable to generate Kakuro");
   setPreview(json as Preview);
  }catch(e){setError(e instanceof Error?e.message:"Kakuro preview failed");}finally{setBusy(false);}
 }
 function create(){if(!preview)return;try{sessionStorage.setItem("studio-kakuro-config",JSON.stringify({settings,seed}))}catch{setError("Unable to save Kakuro settings in browser session");return;}router.push("/projects/new?engine=kakuro");}
 return <DashboardLayout><div className="space-y-5">
 <Link href="/generators" className="text-sm font-semibold text-indigo-700">Back to Puzzle Lab</Link>
 <header><h1 className="text-[28px] font-semibold">Kakuro Puzzle Engine</h1><LabTools engine="kakuro"/><p className="text-sm text-slate-600">Fill each white run with nonrepeating digits from 1–9. Match the Across and Down clue sums to complete a uniquely solvable number crossword.</p></header>
 <div className="grid items-start gap-4 lg:grid-cols-[minmax(290px,350px)_minmax(0,1fr)]"><section className="studio-panel space-y-4"><h2 className="font-semibold">Configure Kakuro</h2>
 <label className="block text-sm">Difficulty preset<select aria-label="Difficulty preset" className="studio-field mt-1" value={settings.difficulty} onChange={e=>{const difficulty=e.target.value as KakuroSettings["difficulty"];setSettings(v=>({...v,difficulty}));setPreview(null);}}>{["Easy","Medium","Hard","Expert"].map(x=><option key={x}>{x}</option>)}</select></label>
 <KakuroSettingsFields value={settings} change={v=>{setSettings(v);setPreview(null);}}/>
 <label className="block text-sm">Seed<input type="number" aria-label="Seed" min={-2147483648} max={2147483647} className="studio-field mt-1" value={seed} onChange={e=>{setSeed(Number(e.target.value));setPreview(null);}}/></label>
 <div className="flex flex-wrap gap-2"><button className="studio-secondary" onClick={()=>{setSeed(Math.floor(Math.random()*2147483647));setPreview(null);}}>New seed</button><button className="studio-primary" disabled={busy} onClick={()=>void generate()}>{busy?"Generating…":"Generate preview"}</button></div>
 <button className="studio-secondary" disabled={busy||!preview} onClick={create}>Create Kakuro project</button>
 <p className="text-xs text-slate-600">Starter digits guarantee the intended solution. Difficulty presets reflect clue and starter density rather than externally calibrated human difficulty.</p>
 </section>
 <section className="studio-panel space-y-4"><div className="flex justify-between items-center gap-2"><h2 className="font-semibold">Verified preview</h2><button className="studio-secondary" disabled={!preview} onClick={()=>setShow(v=>!v)}>{show?"Hide solution":"Show solution"}</button></div>
 {error&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
 {busy&&<p role="status">Constructing clue sums and verifying unique solution…</p>}
 {preview?<><KakuroView data={preview.data} answer={preview.answer} showAnswer={show}/><p className="text-sm text-slate-600">White cells: {preview.data.difficultyEvidence.whiteCells} · Starter target: {preview.data.difficultyEvidence.target} · Actual: {preview.data.givens} · Solver nodes: {preview.data.difficultyEvidence.solverNodes}</p></>:<p className="text-sm text-slate-600">Configure a board to preview the Kakuro sums and verified answer.</p>}
 </section></div></div></DashboardLayout>;
}
