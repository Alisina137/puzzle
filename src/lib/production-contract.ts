import {z} from "zod";
import {projectInput,type ProjectInput,layoutSchema} from "./project-contract";
import {planSchema} from "./composer-contract";
import {engineRegistry} from "./engines/registry";
export const MAX_VARIANTS=20,MAX_BATCH_PUZZLES=1000,MAX_BUNDLE_ITEMS=20,MAX_BUNDLE_BYTES=96*1024*1024;
export const keySchema=z.string().min(16).max(100);
export const variantSchema=z.object({title:z.string().trim().min(1).max(120),theme:z.enum(["animals","space","travel","food","sports"]).optional(),audience:z.enum(["Children","Teenagers","Adults","Seniors","PuzzleEnthusiasts"]).optional(),difficulty:z.enum(["Easy","Medium","Hard","Expert"]).optional(),layout:layoutSchema.optional(),composer:planSchema.optional()}).strict();
export const recipeSchema=z.object({version:z.literal(1),name:z.string().trim().min(1).max(100),base:projectInput,variants:z.array(variantSchema).min(1).max(MAX_VARIANTS),cover:z.enum(["none","digital"]),acknowledgeWarnings:z.boolean()}).strict().superRefine((r,c)=>{if(!r.base.engine&&!r.base.mix)c.addIssue({code:"custom",path:["base"],message:"Choose an explicit puzzle engine or mixed recipe"});if(r.base.puzzleCount*r.variants.length>MAX_BATCH_PUZZLES)c.addIssue({code:"custom",path:["variants"],message:"A batch supports at most 1000 puzzles in total"});});
export type Recipe=z.infer<typeof recipeSchema>;
export function variantInput(r:Recipe,index:number,seed:number):ProjectInput{
 const v=r.variants[index];if(!v)throw Error("Variant unavailable");
 const base=r.base,theme=v.theme??base.theme,difficulty=v.difficulty??base.difficultyLevel;
 const engine=base.engine?{...base.engine,seed,...(v.difficulty&&v.difficulty!==base.difficultyLevel?{settings:engineRegistry[base.engine.type??"word-search"].defaults(difficulty)}:{}),...("source" in base.engine&&base.engine.source.type==="system"?{source:{...base.engine.source,id:theme}}:{})}:undefined;
 const mix=base.mix?{...base.mix,seed,sections:base.mix.sections.map(s=>({...s,...(v.difficulty?{difficulty:v.difficulty}:{})}))}:undefined;
 return projectInput.parse({...base,title:v.title,theme,targetAudience:v.audience??base.targetAudience,difficultyLevel:difficulty,layout:v.layout??base.layout,composer:v.composer??base.composer,engine,mix});
}
export const bundleItemSchema=z.object({exportId:z.string().min(1).max(100),kind:z.enum(["interior","answers","cover"])}).strict();
export const bundleSchema=z.object({version:z.literal(1),title:z.string().trim().min(1).max(120),items:z.array(bundleItemSchema).min(1).max(MAX_BUNDLE_ITEMS),readme:z.string().max(2000)}).strict().refine(v=>new Set(v.items.map(i=>i.exportId+"/"+i.kind)).size===v.items.length,"Select each file only once");
export type BundleConfig=z.infer<typeof bundleSchema>;
export function safeFilename(title:string,extension:string,used:Set<string>){if(!/^[a-z0-9]{1,8}$/.test(extension))throw Error("Unsupported extension");const base=title.normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,72)||"product";let n=1,name=base+"."+extension;while(used.has(name)){name=base+"-"+(++n)+"."+extension;}used.add(name);return name;}
