import {z} from "zod";
import {seeded} from "./word-search";
export const mirrorSettingsSchema=z.object({size:z.union([z.literal(8),z.literal(12),z.literal(16)]),difficulty:z.enum(["Easy","Medium","Hard","Expert"]),axis:z.enum(["vertical","horizontal"])}).strict();
export type MirrorSettings=z.infer<typeof mirrorSettingsSchema>;
export const pointSchema=z.tuple([z.number().int().min(0).max(16),z.number().int().min(0).max(16)]);
export const segmentSchema=z.tuple([pointSchema,pointSchema]);
export type MirrorSegment=z.infer<typeof segmentSchema>;
export const geometrySchema=z.object({size:mirrorSettingsSchema.shape.size,axis:mirrorSettingsSchema.shape.axis,description:z.string().trim().min(5).max(240),segments:z.array(segmentSchema).min(2).max(64)}).strict().superRefine((g,ctx)=>{if(geometryErrors(g).length)ctx.addIssue({code:"custom",message:"Geometry must be distinct, nonzero lines on the source half, within the grid, with at least one off-axis point"});});
export type MirrorGeometry={size:MirrorSettings["size"];axis:MirrorSettings["axis"];description:string;segments:MirrorSegment[]};
export type MirrorPayload={engine:"mirror-drawing";version:1;seed:number;settings:MirrorSettings;description:string;segments:MirrorSegment[]};
export type MirrorAnswer={segments:MirrorSegment[]};
const validSeed=(s:number)=>Number.isInteger(s)&&s>=-2147483648&&s<=2147483647;
export const segmentKey=(s:MirrorSegment)=>s.map(p=>p.join(",")).sort().join(":");
function geometryErrors(g:MirrorGeometry):string[]{const index=g.axis==="vertical"?0:1,half=g.size/2;const seen=new Set<string>();for(const s of g.segments){if(s.some(p=>p.some(v=>!Number.isInteger(v)||v<0||v>g.size)||p[index]>half)||s[0][0]===s[1][0]&&s[0][1]===s[1][1]||s.every(p=>p[index]===half)||seen.has(segmentKey(s)))return ["Invalid source geometry"];seen.add(segmentKey(s));}return [];}
export function reflectSegments(segments:MirrorSegment[],size:number,axis:MirrorSettings["axis"]):MirrorSegment[]{return segments.map(s=>s.map(([x,y])=>axis==="vertical"?[size-x,y]:[x,size-y]) as MirrorSegment);}
export function mirrorPreset(level:string):MirrorSettings{const d=mirrorSettingsSchema.shape.difficulty.safeParse(level);return {size:level==="Easy"?8:level==="Medium"?12:16,difficulty:d.success?d.data:"Medium",axis:"vertical"};}
export function validateMirror(data:MirrorPayload,answer:MirrorAnswer):string[]{if(data?.engine!=="mirror-drawing"||data.version!==1||!validSeed(data.seed)||!mirrorSettingsSchema.safeParse(data.settings).success)return ["Invalid Mirror Drawing contract"];const {size,axis}=data.settings;const g=geometrySchema.safeParse({size,axis,description:data.description,segments:data.segments});if(!g.success)return ["Invalid Mirror Drawing geometry"];const a=z.array(segmentSchema).min(2).max(64).safeParse(answer?.segments);if(!a.success)return ["Invalid Mirror Drawing answer"];const expected=reflectSegments(data.segments,size,axis).map(segmentKey).sort();return JSON.stringify(expected)===JSON.stringify(a.data.map(segmentKey).sort())?[]:["Reflected lines do not match the exact symmetry axis"];}
const pack=["Angular kite","Faceted leaf","Geometric shield","Folded fan","Crystal emblem","Stepped ornament"] as const;
export function generateMirror(settings:MirrorSettings,source:unknown,seed:number){
 const s=mirrorSettingsSchema.parse(settings);if(!validSeed(seed))throw Error("Invalid Mirror Drawing signed seed");
 let geometry:MirrorGeometry;
 if(source!==null&&source!==undefined){geometry=geometrySchema.parse(source);if(geometry.size!==s.size||geometry.axis!==s.axis)throw Error("Asset does not match selected grid and axis");}
 else{const rng=seeded(seed),n=s.size,h=n/2,level={Easy:0,Medium:1,Hard:2,Expert:3}[s.difficulty],pick=(lo:number,hi:number)=>lo+Math.floor(rng()*(hi-lo+1)),style=pick(0,pack.length-1),name=pack[style],segments:MirrorSegment[]=[];
 const points:[number,number][]=[[h,1],[pick(1,h-1),pick(2,Math.floor(n/2)-1)],[pick(0,h-2),pick(Math.floor(n/2),Math.floor(n/2)+1)],[pick(1,h-1),pick(Math.floor(n/2)+2,n-1)],[h,n-1]];
 if(style===1)points[2][0]=0;else if(style===2)points[1][0]=points[2][0]=1;else if(style===3)points[3][0]=h-1;else if(style===4)points[1][0]=points[3][0]=h-2;else if(style===5){points[2][1]=Math.floor(n/2)+1;points.splice(2,0,[points[1][0],Math.floor(n/2)]);}\n const outline=points.length-1;for(let i=1;i<points.length;i++)segments.push([points[i-1],points[i]]);
 const seen=new Set(segments.map(segmentKey));for(let i=0;i<level+1;i++){const p:[number,number]=[pick(0,h-1),pick(2,n-2)],q:[number,number]=[h,pick(2,n-2)];const seg:MirrorSegment=[p,q];if(!seen.has(segmentKey(seg))){segments.push(seg);seen.add(segmentKey(seg));}}
 geometry={size:n,axis:s.axis,description:name+" with a polygonal outline and "+(segments.length-outline)+" interior line(s). Copy the shown half across the "+s.axis+" axis.",segments:s.axis==="vertical"?segments:segments.map(line=>line.map(([x,y])=>[y,x]) as MirrorSegment)};
 }
 const data:MirrorPayload={engine:"mirror-drawing",version:1,seed,settings:s,description:geometry.description,segments:geometry.segments};const answer={segments:reflectSegments(data.segments,s.size,s.axis)};const errors=validateMirror(data,answer);if(errors.length)throw Error(errors.join("; "));return {data,answer,difficultyScore:{score:Math.min(100,20+s.size*2+data.segments.length*4),label:s.difficulty,breakdown:{size:s.size,segments:data.segments.length}},qualityScore:100};
}
