"use client";
import {LabTools} from "@/components/engines/LabSession";
import {useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {SudokuView,SudokuSettingsFields} from "@/components/engines/Sudoku";
import {sudokuPreset,sudokuSettingsSchema,type SudokuSettings,type SudokuPayload,type SudokuAnswer} from "@/lib/engines/sudoku";
type Preview={seed:number;data:SudokuPayload;answer:SudokuAnswer;difficultyScore:{score:number;label:string;breakdown:object}};
export default function SudokuLab(){
 const router=useRouter();
 const [settings,setSettings]=useState<SudokuSettings>(sudokuPreset("Easy")),[seed,setSeed]=useState(12345),[result,setResult]=useState<Preview|null>(null);
 const [busy,setBusy]=useState(false),[show,setShow]=useState(false),[error,setError]=useState("");
 async function generate(){
  setBusy(true);setError("");setResult(null);setShow(false);
  try{
   const parsed=sudokuSettingsSchema.safeParse(settings);
   if(!parsed.success)throw Error(parsed.error.issues.map(v=>v.message).join("; "));
   if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Enter a valid signed 32-bit seed.");
   const response=await fetch("/api/generators/sudoku/preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({settings,seed})});
   const body=await response.json().catch(()=>null);
   if(!response.ok)throw Error(body?.error||"Unable to generate Sudoku.");
   setResult(body as Preview);
  }catch(e){setError(e instanceof Error?e.message:"Unable to preview Sudoku");}finally{setBusy(false);}
 }
 function createProject(){
  if(!result)return;
  try{sessionStorage.setItem("studio-sudoku-config",JSON.stringify({settings,seed}))}catch{setError("Browser session storage is required to transfer these settings.");return;}
  router.push("/projects/new?engine=sudoku");
 }
 return <DashboardLayout><div className="space-y-5"><Link href="/generators" className="text-sm font-semibold text-indigo-700">Back to Puzzle Lab</Link><header><h1 className="text-[28px] font-semibold">Sudoku Puzzle Engine</h1><LabTools engine="sudoku"/><p className="text-sm text-slate-600">Generate reproducible 4×4, 6×6 and 9×9 number puzzles with exactly one verified solution and recorded difficulty evidence.</p></header>
 <div className="grid items-start gap-4 lg:grid-cols-[minmax(290px,350px)_minmax(0,1fr)]"><section className="studio-panel space-y-4"><h2 className="font-semibold">Configure puzzle</h2>
 <label className="block text-sm">Preset<select aria-label="Difficulty preset" className="studio-field mt-1" value={settings.difficulty} onChange={e=>{setSettings(v=>({...v,difficulty:e.target.value as SudokuSettings["difficulty"]}));setResult(null);setShow(false)}}>{["Easy","Medium","Hard","Expert"].map(x=><option key={x}>{x}</option>)}</select></label>
 <SudokuSettingsFields value={settings} change={v=>{setSettings(v);setResult(null);setShow(false)}}/>
 <label className="block text-sm">Seed<input aria-label="Seed" type="number" className="studio-field mt-1" min={-2147483648} max={2147483647} value={seed} onChange={e=>{setSeed(Number(e.target.value));setResult(null);setShow(false)}}/></label>
 <div className="flex flex-wrap gap-2"><button className="studio-secondary" onClick={()=>{setSeed(Math.floor(Math.random()*2147483647));setResult(null);setShow(false)}}>New seed</button><button className="studio-primary" disabled={busy} onClick={()=>void generate()}>{busy?"Generating…":"Generate preview"}</button></div>
 <button className="studio-secondary" disabled={busy||!result} onClick={createProject}>Create Sudoku project</button><p className="text-xs text-slate-600">Puzzles are generated from number rules and require no external vocabulary or commercial word rights.</p>
 </section><section className="studio-panel space-y-4"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold">Verified preview</h2><button className="studio-secondary" disabled={!result} onClick={()=>setShow(v=>!v)}>{show?"Hide solution":"Show solution"}</button></div>
 {error&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
 {busy&&<p role="status" className="text-sm">Solving and checking uniqueness…</p>}
 {result?<><SudokuView data={result.data} answer={result.answer} showAnswer={show}/><p className="text-sm text-slate-600">Clue target: {result.data.difficultyEvidence.target} · Actual: {result.data.clues} · Solver nodes: {result.data.difficultyEvidence.solverNodes} · Verified uniqueness</p></>:<p className="text-sm text-slate-600">Choose a board size, difficulty and optional symmetry, then generate a verified puzzle.</p>}
 </section></div></div></DashboardLayout>;
}
