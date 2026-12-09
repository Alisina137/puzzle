"use client";
import type {KakuroSettings,KakuroPayload,KakuroAnswer} from "@/lib/engines/kakuro";
export function KakuroSettingsFields({value,change}:{value:KakuroSettings;change:(v:KakuroSettings)=>void}){
 const patch=(p:Partial<KakuroSettings>)=>change({...value,...p});
 return <div className="space-y-3">
 <label className="block text-sm">Grid size<select aria-label="Kakuro grid size" className="studio-field mt-1" value={value.size} onChange={e=>patch({size:Number(e.target.value) as KakuroSettings["size"]})}><option value={5}>5×5 · Starter</option><option value={7}>7×7 · Intermediate</option><option value={9}>9×9 · Advanced</option></select></label>
 <label className="block text-sm">Difficulty<select aria-label="Kakuro difficulty" className="studio-field mt-1" value={value.difficulty} onChange={e=>patch({difficulty:e.target.value as KakuroSettings["difficulty"]})}>{["Easy","Medium","Hard","Expert"].map(v=><option key={v}>{v}</option>)}</select></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.symmetric} onChange={e=>patch({symmetric:e.target.checked})}/> Rotationally symmetric starter digits</label>
 </div>;
}
export function KakuroView({data,answer,showAnswer=false}:{data:KakuroPayload;answer?:KakuroAnswer|null;showAnswer?:boolean}){
 const n=data.settings.size;
 return <div className="space-y-3" aria-label={showAnswer?"Kakuro solution":"Kakuro puzzle"}><div className="max-w-full overflow-x-auto">
 <div role="img" aria-label={`Kakuro ${n} by ${n} ${showAnswer?"solution":"puzzle"} grid`} className="mx-auto grid w-full max-w-[440px] border-2 border-slate-800 bg-slate-800" style={{gridTemplateColumns:`repeat(${n},minmax(0,1fr))`}}>
 {data.grid.flatMap((row,r)=>row.map((cell,c)=>{const value=cell.kind==="white"?(showAnswer?answer?.grid[r]?.[c]??cell.given:cell.given):null;
  return <div key={r+":"+c} className={"relative flex aspect-square items-center justify-center border border-slate-600 "+(cell.kind==="block"?"bg-slate-800":"bg-white")}>
   {cell.kind==="block"?(cell.down!==undefined||cell.right!==undefined)?<>
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="0" x2="100" y2="100" stroke="#94a3b8" strokeWidth="2"/></svg>
    {cell.down!==undefined&&<span className="absolute top-[2%] right-[6%] text-[clamp(7px,1.65vw,12px)] font-bold text-white">{cell.down}</span>}
    {cell.right!==undefined&&<span className="absolute bottom-[2%] left-[6%] text-[clamp(7px,1.65vw,12px)] font-bold text-white">{cell.right}</span>}
   </>:null:<span className={"font-mono text-[clamp(12px,2.5vw,22px)] "+(cell.given?"font-bold text-slate-900":showAnswer?"text-indigo-700":"text-slate-500")}>{value??""}</span>}
  </div>;}))}
 </div></div><p className="text-xs text-slate-600">{n}×{n} · {data.givens} starter digits · {data.settings.difficulty} · Unique verified solution · Across sums lower-left, Down sums upper-right</p></div>;
}
