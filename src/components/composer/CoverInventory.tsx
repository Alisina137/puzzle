"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useRemote,Problem,Pager} from "@/components/projects/workspace";
import type {CoverSource,CoverArtifact,InventoryPage} from "@/lib/cover-inventory";
import type {WrapDimensions} from "@/lib/cover-contract";

export function CoverSourcePicker({id,mode,selected,onSelect}:{id:string;mode:"wrap"|"marketing";selected:CoverSource|null;onSelect:(s:CoverSource|null)=>void}){
 const [page,setPage]=useState(1);
 const r=useRemote<InventoryPage<CoverSource>>("/api/projects/"+encodeURIComponent(id)+"/cover-inventory?kind=sources&page="+page);
 const items=r.data?.items??[],visible=selected&&!items.some(i=>i.id===selected.id)?[selected,...items]:items;
 const eligible=(s:CoverSource)=>mode==="wrap"?s.printEligible:s.marketingEligible;
 useEffect(()=>{
  if(!selected)return;
  const fresh=r.data?.items.find(s=>s.id===selected.id);
  if(fresh&&(fresh.available!==selected.available||fresh.current!==selected.current||
   fresh.printEligible!==selected.printEligible||fresh.marketingEligible!==selected.marketingEligible||fresh.sha256!==selected.sha256))onSelect(fresh);
 },[r.data,selected,onSelect]);
 return <div className="space-y-3">
  <Problem error={r.error} retry={r.refresh} stale={!!r.data}/>
  <label className="block text-sm">Interior export
   <select className="studio-field mt-1" value={selected?.id??""} onChange={e=>onSelect(visible.find(s=>s.id===e.target.value)??null)}>
    <option value="">Select a verified interior</option>
    {visible.map(s=><option key={s.id} value={s.id} disabled={!eligible(s)}>{s.title} · {s.pageCount} pages · {s.purpose}{!eligible(s)?" · unavailable for this export":""}</option>)}
   </select>
  </label>
  {r.loading&&!r.data&&<p role="status" className="text-sm">Loading interior history…</p>}
  {r.data&&!r.data.total&&<p className="text-sm">No completed interiors yet. Export the project interior first.</p>}
  {r.data&&<Pager page={page} total={r.data.total} setPage={setPage}/>}
  {items.some(s=>!eligible(s))&&<details className="text-sm"><summary>Why some interiors are unavailable</summary>
   <ul className="list-disc pl-5">{items.filter(s=>!eligible(s)).map(s=><li key={s.id}>{s.title}: {s.reason??(mode==="wrap"?"Unsupported print geometry or layout":"Fewer than three puzzle pages")}</li>)}</ul>
  </details>}
  {selected&&<div className="rounded-lg border p-3 text-sm space-y-1" aria-label="Selected interior verification">
   <p className="font-medium">Selected interior: {selected.title}</p>
   <p>{selected.width} × {selected.height} pt · {selected.pageCount} pages · {selected.purpose}</p>
   <p>{selected.available?"PDF file integrity verified":"PDF file unavailable"} · {selected.current?"Matches current interior":"Does not match current interior"}</p>
   {selected.reason&&<p className="text-amber-800">{selected.reason}</p>}
   {!eligible(selected)&&!selected.reason&&<p className="text-amber-800">{mode==="wrap"?"Use an even-page supported print interior without separate answers.":"At least three actual puzzle pages are required."}</p>}
   {selected.sha256&&<p className="break-all text-xs">Interior SHA-256: {selected.sha256}</p>}
  </div>}
 </div>;
}
export function WrapReadiness({wrap,profileReady,confirmed,dimensionsEntered}:{wrap:WrapDimensions|null;profileReady:boolean;confirmed:boolean;dimensionsEntered:boolean}){
 return <div className="rounded-lg border p-3 text-sm space-y-1" aria-label="Print wrap readiness">
  <h3 className="font-semibold">Print wrap readiness</h3>
  <p>{wrap?"Measured print geometry available":"Select an eligible print interior."}</p>
  {wrap&&<><p>Wrap: {(wrap.width/72).toFixed(3)} × {(wrap.height/72).toFixed(3)} in · spine {(wrap.spine/72).toFixed(3)} in · bleed {(wrap.bleed/72).toFixed(3)} in</p>
   <p>{wrap.spineTextAllowed?"Spine text can fit this profile.":"Spine text is not supported for this page count."} Barcode area reserved.</p></>}
  <p role="status">{profileReady?"Calculator dimensions match.":confirmed&&dimensionsEntered?"Calculator dimensions do not match the measured wrap.":"Confirm the official calculator dimensions for this exact interior and paper."}</p>
 </div>;
}
export function CoverArtifactHistory({id}:{id:string}){
 const [page,setPage]=useState(1);
 const r=useRemote<InventoryPage<CoverArtifact>>("/api/projects/"+encodeURIComponent(id)+"/cover-inventory?kind=artifacts&page="+page);
 return <section className="studio-panel space-y-3"><h2 className="font-semibold">Cover export history</h2>
  <p className="text-sm text-slate-600">Each retained file is checked against its saved SHA-256. Historical files remain tied to their original source.</p>
  <Problem error={r.error} retry={r.refresh} stale={!!r.data}/>
  {r.loading&&!r.data&&<p role="status">Checking cover files…</p>}
  {r.data&&!r.data.total&&<p className="text-sm">No saved cover exports yet.</p>}
  {r.data?.items.map(a=><article key={a.id} className="border-t py-3 space-y-1 text-sm">
   <p className="font-medium">{a.name} · {a.kind} · {new Date(a.createdAt).toLocaleString()}</p>
   <p className="break-all text-xs">SHA-256: {a.sha256}</p>
   <div className="flex flex-wrap gap-3"><Link className="text-indigo-700 underline" href={"/exports/"+a.id}>Details</Link>
    {a.available?<a className="text-indigo-700 underline" href={"/api/exports/"+a.id+"/download"}>Download</a>:<span className="text-amber-800">File missing or failed integrity checks</span>}</div>
  </article>)}
  {r.data&&<Pager page={page} total={r.data.total} setPage={setPage}/>}
 </section>;
}
