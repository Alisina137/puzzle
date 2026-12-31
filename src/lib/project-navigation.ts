export const NAVIGATOR_PAGE_SIZE=40;
export const PROJECT_ZOOMS=[75,100,125,150,200] as const;
export type NavigatorSlot={id:string;displayNumber:number;puzzle:{id:string;difficulty:string};puzzleVersion:{data:unknown}};
export type NavigatorState={selected:string;search:string;page:number;zoom:number};
export function matchesPuzzle(slot:NavigatorSlot,search:string){
 const q=search.trim().toLowerCase();if(!q)return true;
 const data=slot.puzzleVersion.data as {engine?:string;words?:unknown}|null;
 return [String(slot.displayNumber),"puzzle "+slot.displayNumber,slot.puzzle.difficulty,data?.engine??"",
  ...(Array.isArray(data?.words)?data.words.filter((w):w is string=>typeof w==="string"):[])]
  .some(v=>v.toLowerCase().includes(q));
}
export function slotForQuality(slots:readonly NavigatorSlot[],puzzleId:string){return slots.find(s=>s.puzzle.id===puzzleId)?.id??null;}
export function pageForSlot(slots:readonly NavigatorSlot[],id:string){return Math.floor(Math.max(0,slots.findIndex(s=>s.id===id))/NAVIGATOR_PAGE_SIZE)+1;}
export function validNavigatorState(value:unknown):Partial<NavigatorState>{
 if(!value||typeof value!=="object")return {};
 const v=value as Partial<NavigatorState>;
 return {...(typeof v.search==="string"?{search:v.search.slice(0,120)}:{}),
  ...(Number.isInteger(v.page)&&Number(v.page)>0?{page:Math.min(10000,Number(v.page))}:{}),
  ...(PROJECT_ZOOMS.includes(v.zoom as typeof PROJECT_ZOOMS[number])?{zoom:v.zoom}: {})};
}
