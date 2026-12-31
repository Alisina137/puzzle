"use client";
import {useState} from "react";
import {LabTools} from "@/components/engines/LabSession";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {DashboardLayout} from "@/components/layout/DashboardLayout";
import {SourceFields} from "@/components/engines/WordSearchControls";
import {CrosswordSettingsFields,SecretCodeSettingsFields,CrosswordView,SecretCodeView} from "@/components/engines/Phase07Puzzles";
import {crosswordPreset,crosswordSettingsSchema,type CrosswordSettings,type CrosswordPayload,type CrosswordAnswer} from "@/lib/engines/crossword";
import {secretCodePreset,secretCodeSettingsSchema,type SecretCodeSettings,type SecretCodePayload,type SecretCodeAnswer} from "@/lib/engines/secret-code";
import type {LabConfig} from "@/lib/engines/lab-contract";
type Source=LabConfig["source"];
type Result={seed:number;data:CrosswordPayload|SecretCodePayload;answer:CrosswordAnswer|SecretCodeAnswer;source:string;rightsApproved:boolean;difficultyScore:{score:number;label:string}};
export function Phase07Lab({engine}:{engine:"crossword"|"secret-code"}){
 const router=useRouter(),isCrossword=engine==="crossword";
 const [difficulty,setDifficulty]=useState("Easy");
 const [cross,setCross]=useState<CrosswordSettings>(crosswordPreset("Easy"));
 const [secret,setSecret]=useState<SecretCodeSettings>(secretCodePreset("Easy"));
 const [source,setSource]=useState<Source>({type:"system",id:"animals"});
 const [seed,setSeed]=useState(12345),[result,setResult]=useState<Result|null>(null),[show,setShow]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const settings=isCrossword?cross:secret;
 const label=isCrossword?"Crossword":"Secret Code";
 const change=()=>{setDifficulty("Custom");setResult(null);setShow(false);};
 async function preview(){
  setBusy(true);setError("");setResult(null);setShow(false);
  try{
   const checked=isCrossword?crosswordSettingsSchema.safeParse(cross):secretCodeSettingsSchema.safeParse(secret);
   if(!checked.success)throw Error(checked.error.issues.map(i=>i.message).join("; "));
   if(!Number.isInteger(seed)||seed< -2147483648||seed>2147483647)throw Error("Enter a valid signed seed.");
   const r=await fetch("/api/generators/phase07/preview",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({engine,settings,source,seed})});
   const body=await r.json().catch(()=>null);
   if(!r.ok)throw Error(body?.error||"Preview request failed");
   setResult(body as Result);
  }catch(e){setError(e instanceof Error?e.message:"Preview failed");}finally{setBusy(false);}
 }
 function createProject(){
  if(!result)return;
  try{sessionStorage.setItem("studio-phase07-config",JSON.stringify({engine,settings,source,seed,difficulty}))}catch{setError("Cannot save wizard settings in this browser");return;}
  router.push("/projects/new?engine="+engine);
 }
 return <DashboardLayout><div className="space-y-5">
  <Link href="/generators" className="text-sm font-medium text-indigo-700">Back to Puzzle Lab</Link>
  <header><h1 className="text-[28px] font-semibold">{label} Puzzle Engine</h1><LabTools engine={engine}/><p className="text-sm text-slate-600">{isCrossword?"Place crossing words into a connected numbered Across and Down grid. Clues use transparent anagrams or first-letter hints, not unverified dictionary definitions.":"Crack a single consistent number-to-letter substitution with starter hints and verified solution words."}</p></header>
  <div className="grid items-start gap-4 lg:grid-cols-[minmax(290px,350px)_minmax(0,1fr)]">
   <section className="studio-panel space-y-4"><h2 className="font-semibold">Configure puzzle</h2>
   <label className="block text-sm">Difficulty preset<select aria-label="Difficulty preset" className="studio-field mt-1" value={difficulty} onChange={e=>{const level=e.target.value;setDifficulty(level);if(level!=="Custom"){if(isCrossword)setCross(crosswordPreset(level));else setSecret(secretCodePreset(level));}setResult(null);setShow(false);}}>{["Easy","Medium","Hard","Expert","Custom"].map(v=><option key={v}>{v}</option>)}</select></label>
   {isCrossword?<CrosswordSettingsFields value={cross} change={v=>{setCross(v);change()}}/>:<SecretCodeSettingsFields value={secret} change={v=>{setSecret(v);change()}}/>}
   <SourceFields value={source} change={v=>{setSource(v);setResult(null)}}/>
   <label className="block text-sm">Seed<input aria-label="Seed" type="number" min={-2147483648} max={2147483647} className="studio-field mt-1" value={seed} onChange={e=>{setSeed(Number(e.target.value));setResult(null)}}/></label>
   <div className="flex flex-wrap gap-2"><button className="studio-secondary" onClick={()=>{setSeed(Math.floor(Math.random()*2147483647));setResult(null)}}>New seed</button><button className="studio-primary" disabled={busy} onClick={()=>void preview()}>{busy?"Generating…":"Generate preview"}</button></div>
   <button className="studio-secondary" disabled={!result||busy} onClick={createProject}>Create {label} project</button>
   <p className="text-xs text-slate-600">Private and pasted word sources are frozen at project creation. Commercial export is blocked until resource rights have been attested.</p>
   </section>
   <section className="studio-panel min-w-0 space-y-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Verified preview</h2><button className="studio-secondary" disabled={!result} onClick={()=>setShow(v=>!v)}>{show?"Hide answers":"Show answers"}</button></div>
    {error&&<p role="alert" className="rounded bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {busy&&<p role="status">Generating puzzle…</p>}
    {result?.data.engine==="crossword"?<CrosswordView data={result.data} answer={result.answer as CrosswordAnswer} showAnswer={show}/>:result?.data.engine==="secret-code"?<SecretCodeView data={result.data} answer={result.answer as SecretCodeAnswer} showAnswer={show}/>:<p className="text-sm text-slate-600">Choose a word source and generate a verified preview.</p>}
    {result&&<p className="text-sm text-slate-600">{result.source} · Score {result.difficultyScore.score} {result.rightsApproved?"":"· Rights review required for export"}</p>}
   </section>
  </div>
 </div></DashboardLayout>;
}
