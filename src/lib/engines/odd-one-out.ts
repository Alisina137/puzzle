import {z} from "zod";
import {seeded} from "./word-search";
export const oddSettingsSchema=z.object({rows:z.union([z.literal(4),z.literal(6),z.literal(8)]),choices:z.union([z.literal(4),z.literal(5),z.literal(6)]),difficulty:z.enum(["Easy","Medium","Hard","Expert"]),mode:z.enum(["mixed","shape","fill","dots"])}).strict();
export type OddSettings=z.infer<typeof oddSettingsSchema>;
export const oddSymbolSchema=z.object({shape:z.enum(["circle","square","triangle","diamond"]),fill:z.enum(["solid","outline"]),dots:z.union([z.literal(1),z.literal(2),z.literal(3)])}).strict();
export type OddSymbol=z.infer<typeof oddSymbolSchema>;
export const oddRuleSchema=z.enum(["shape","fill","dots"]);
export type OddRule=z.infer<typeof oddRuleSchema>;
const rowSchema=z.object({rule:oddRuleSchema,choices:z.array(oddSymbolSchema).min(4).max(6)}).strict();
export type OddRow=z.infer<typeof rowSchema>;
export type OddPayload={engine:"odd-one-out";version:1;seed:number;settings:OddSettings;rows:OddRow[]};
export type OddAnswer={indices:number[]};
const shapes=["circle","square","triangle","diamond"] as const;
const fills=["solid","outline"] as const;
const dots=[1,2,3] as const;
const rules=["shape","fill","dots"] as const;
const validSeed=(n:number)=>Number.isInteger(n)&&n>=-2147483648&&n<=2147483647;
export const oddRuleLabel=(rule:OddRule)=>({shape:"Shape",fill:"Fill",dots:"Dots"})[rule];
export function oddPreset(level:string):OddSettings{const d=oddSettingsSchema.shape.difficulty.safeParse(level);const difficulty=d.success?d.data:"Medium";return {rows:difficulty==="Easy"?4:difficulty==="Medium"?6:8,choices:difficulty==="Easy"?4:difficulty==="Medium"?5:6,difficulty,mode:difficulty==="Easy"?"shape":"mixed"};}
export function solveOddRow(row:OddRow):number|null{
 const parsed=rowSchema.safeParse(row);if(!parsed.success)return null;const r=parsed.data,groups=new Map<string|number,number[]>();
 r.choices.forEach((s,i)=>{const value=s[r.rule],group=groups.get(value)??[];group.push(i);groups.set(value,group);});
 if(groups.size!==2)return null;const counts=[...groups.values()],single=counts.find(v=>v.length===1),major=counts.find(v=>v.length===r.choices.length-1);
 return single&&major?single[0]:null;
}
export function oddIdentity(data:OddPayload){const parsed=z.array(rowSchema).min(4).max(8).safeParse(data?.rows);return parsed.success?parsed.data.map(r=>({rule:r.rule,choices:r.choices.map(s=>[s.shape,s.fill,s.dots])})):null;}
export function validateOdd(data:OddPayload,answer:OddAnswer):string[]{
 if(data?.engine!=="odd-one-out"||data.version!==1||!validSeed(data.seed)||!oddSettingsSchema.safeParse(data.settings).success)return ["Invalid Odd One Out contract"];
 const p=z.array(rowSchema).length(data.settings.rows).safeParse(data.rows),a=z.array(z.number().int().min(0).max(data.settings.choices-1)).length(data.settings.rows).safeParse(answer?.indices);
 if(!p.success||!a.success)return ["Invalid Odd One Out rows or answers"];
 const seen=new Set<string>();for(let i=0;i<p.data.length;i++){const row=p.data[i];if(row.choices.length!==data.settings.choices||(data.settings.mode!=="mixed"&&row.rule!==data.settings.mode)||solveOddRow(row)!==a.data[i])return ["Each row must contain exactly one outlier under its stated rule"];
 const key=JSON.stringify([row.rule,row.choices.map(s=>[s.shape,s.fill,s.dots])]);if(seen.has(key))return ["Duplicate comparison row"];seen.add(key);}
 return [];
}
export function generateOdd(settings:OddSettings,_source:unknown,seed:number){
 const s=oddSettingsSchema.parse(settings);if(!validSeed(seed))throw Error("Invalid Odd One Out signed seed");const rng=seeded(seed),pick=<T,>(values:readonly T[]):T=>values[Math.floor(rng()*values.length)],rows:OddRow[]=[],indices:number[]=[],seen=new Set<string>();
 const level=["Easy","Medium","Hard","Expert"].indexOf(s.difficulty);
 for(let attempt=0;rows.length<s.rows&&attempt<500;attempt++){
  const rule:OddRule=s.mode==="mixed"?pick(rules):s.mode,base:OddSymbol={shape:pick(shapes),fill:pick(fills),dots:pick(dots)},odd=Math.floor(rng()*s.choices);
  const other:OddSymbol={...base};if(rule==="shape")other.shape=pick(shapes.filter(x=>x!==base.shape));else if(rule==="fill")other.fill=pick(fills.filter(x=>x!==base.fill));else other.dots=pick(dots.filter(x=>x!==base.dots));
  const choices=Array.from({length:s.choices},(_,i)=>{const v:OddSymbol={...(i===odd?other:base)};if(level>=2){if(rule!=="shape")v.shape=pick(shapes);if(rule!=="fill")v.fill=pick(fills);if(rule!=="dots")v.dots=pick(dots);}else if(level===1){if(rule==="dots")v.shape=pick(shapes);else v.dots=pick(dots);}return v;});
  const row={rule,choices},key=JSON.stringify([rule,choices.map(v=>[v.shape,v.fill,v.dots])]);if(seen.has(key)||solveOddRow(row)!==odd)continue;seen.add(key);rows.push(row);indices.push(odd);
 }
 if(rows.length!==s.rows)throw Error("Unable to create distinct comparison rows");const data:OddPayload={engine:"odd-one-out",version:1,seed,settings:s,rows},answer={indices};const errors=validateOdd(data,answer);if(errors.length)throw Error(errors.join("; "));
 return {data,answer,difficultyScore:{score:Math.min(100,20+level*18+s.choices*3),label:s.difficulty,breakdown:{rows:s.rows,choices:s.choices,rule:s.mode,nuisanceVariation:level>=1}},qualityScore:100};
}
// Identical normalized geometry shared by the SVG and PDF renderers.
export function oddShapePoints(shape:OddSymbol["shape"]):[number,number][]{
 if(shape==="square")return [[.18,.18],[.82,.18],[.82,.82],[.18,.82]];
 if(shape==="triangle")return [[.5,.12],[.88,.83],[.12,.83]];
 if(shape==="diamond")return [[.5,.08],[.92,.5],[.5,.92],[.08,.5]];
 return [];
}
export function oddDotCenters(symbol:OddSymbol):[number,number][]{return Array.from({length:symbol.dots},(_,i)=>[.5+(i-(symbol.dots-1)/2)*.13,symbol.shape==="triangle" ? .62 : .5]);}
