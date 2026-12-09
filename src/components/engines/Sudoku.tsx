"use client";
import type {SudokuPayload,SudokuAnswer,SudokuSettings} from "@/lib/engines/sudoku";
export function SudokuSettingsFields({value,change}:{value:SudokuSettings;change:(v:SudokuSettings)=>void}){
 const patch=(part:Partial<SudokuSettings>)=>change({...value,...part});
 return <div className="space-y-3">
 <label className="block text-sm">Grid size<select aria-label="Grid size" className="studio-field mt-1" value={value.size} onChange={e=>patch({size:Number(e.target.value) as SudokuSettings["size"]})}><option value={4}>4×4 · 2×2 boxes</option><option value={6}>6×6 · 2×3 boxes</option><option value={9}>9×9 · 3×3 boxes</option></select></label>
 <label className="block text-sm">Difficulty<select aria-label="Sudoku difficulty" className="studio-field mt-1" value={value.difficulty} onChange={e=>patch({difficulty:e.target.value as SudokuSettings["difficulty"]})}>{["Easy","Medium","Hard","Expert"].map(level=><option key={level}>{level}</option>)}</select></label>
 <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.symmetric} onChange={e=>patch({symmetric:e.target.checked})}/> Rotationally symmetric givens</label>
 </div>;
}
export function SudokuView({data,answer,showAnswer=false}:{data:SudokuPayload;answer?:SudokuAnswer|null;showAnswer?:boolean}){
 const n=data.settings.size,br=n===6?2:n===4?2:3,bc=n===6?3:n===4?2:3;
 return <div className="space-y-3" aria-label={showAnswer?"Sudoku solution":"Sudoku puzzle"}>
 <div className="max-w-full overflow-auto"><div className="mx-auto grid w-full max-w-[420px] bg-white" style={{gridTemplateColumns:`repeat(${n},minmax(0,1fr))`,border:"2px solid #0f172a"}} role="img" aria-label={`Sudoku ${n} by ${n} ${showAnswer?"solved":"puzzle"} grid`}>
 {data.grid.flatMap((row,r)=>row.map((v,c)=>{const shown=showAnswer?answer?.grid[r]?.[c]??v:v;return <div key={r+":"+c} style={{aspectRatio:"1/1",borderRight:c===n-1?"0":(c+1)%bc===0?"2px solid #0f172a":"1px solid #cbd5e1",borderBottom:r===n-1?"0":(r+1)%br===0?"2px solid #0f172a":"1px solid #cbd5e1"}} className={"flex items-center justify-center font-mono text-[clamp(10px,2.3vw,22px)] "+(v?"font-semibold text-slate-900":showAnswer?"text-indigo-700":"text-slate-600")}>{shown||""}</div>;}))}
 </div></div><p className="text-xs text-slate-600">{n}×{n} · {data.clues} clues · {data.settings.difficulty} · One verified solution · {data.settings.symmetric?"Symmetric":"Asymmetric"} givens</p>
 </div>;
}
