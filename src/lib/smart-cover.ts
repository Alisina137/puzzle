import {z} from "zod";
export const audiences=["Children","Teenagers","Adults","Seniors","PuzzleEnthusiasts"] as const;
export const designFamilies=["illustrated-adventure","colorful-activity","contemporary-graphic","mystery-discovery","thematic-editorial","calm-relaxing","modern-minimalist","high-readability","premium-geometric","elite-challenge"] as const;
export const familyNames=["Illustrated Adventure","Colorful Activity Collection","Contemporary Graphic","Mystery and Discovery","Thematic Editorial","Calm and Relaxing","Modern Minimalist","High-Readability Editorial","Premium Geometric","Elite Challenge"] as const;
export const badges=["starburst","triangle","circle","rectangle","ribbon","capsule","outline","text","hidden"] as const;
const hex=z.string().regex(/^#[0-9a-fA-F]{6}$/);
const region=z.object({x:z.number().min(.04).max(.9),y:z.number().min(.04).max(.92),w:z.number().min(.08).max(.92),h:z.number().min(.04).max(.92)}).strict().refine(r=>r.x+r.w<=.96000001&&r.y+r.h<=.96000001,"Region outside safe bounds");
export const referenceSchema=z.object({match:z.enum(["close","balanced","loose"]),colors:z.object({bg:hex,fg:hex,accent:hex}).strict(),title:region,visual:region,subtitle:region.optional(),header:region.optional(),footer:region.optional(),count:region.optional(),specification:region.optional(),back:region.optional(),font:z.enum(["sans","serif","bold"]).optional(),badge:z.enum(badges).optional(),specBadge:z.enum(badges).optional(),artDensity:z.number().min(.1).max(.7).optional(),templateAssetId:z.string().regex(/^cover-art-[a-f0-9-]{36}$/).optional(),templateReviewed:z.boolean().optional(),align:z.enum(["left","center"]),preserve:z.array(z.enum(["layout","colors","typography","badges","artwork"])).max(5),sourceName:z.string().max(120)}).strict();
export const designSchema=z.object({mode:z.enum(["smart","reference"]),colors:z.object({bg:hex,fg:hex,accent:hex}).strict().optional(),positions:z.object({title:region.optional(),subtitle:region.optional(),header:region.optional(),footer:region.optional(),visual:region.optional(),count:region.optional(),specification:region.optional(),back:region.optional()}).strict().optional(),letterSpacing:z.number().min(0).max(3).optional(),lineGap:z.number().min(0).max(12).optional(),highlightWords:z.boolean().optional(),family:z.enum(designFamilies),variant:z.number().int().min(0).max(11),badge:z.enum(badges),specBadge:z.enum(badges),composition:z.enum(["puzzle","theme","integrated","modular"]),font:z.enum(["sans","serif","bold"]),density:z.number().min(.1).max(.7),showAudience:z.boolean(),showDifficulty:z.boolean(),showFeatures:z.boolean(),series:z.string().max(70),artworkId:z.string().regex(/^cover-art-[a-f0-9-]{36}$/).optional(),sampleNumbers:z.array(z.number().int().min(1).max(300)).max(4).refine(a=>new Set(a).size===a.length).optional(),reference:referenceSchema.optional()}).strict().refine(d=>d.mode!=="reference"||!!d.reference,"Reference settings required");
export type Design=z.infer<typeof designSchema>;
export type CoverFacts={audience:string;difficulty:string;theme:string;type:string;count:number;specification:string;solutions:boolean;largePrint:boolean;verified:boolean};
export const audienceLabel=(s:string)=>s==="PuzzleEnthusiasts"?"Puzzle enthusiasts":s;
export const puzzleNames:Record<string,string>={"word-search":"Word Search",maze:"Maze","word-scramble":"Word Scramble",crossword:"Crossword","secret-code":"Secret Code",sudoku:"Sudoku",kakuro:"Kakuro",nonogram:"Nonogram","mirror-drawing":"Mirror Drawing","odd-one-out":"Odd One Out",mixed:"Mixed Puzzles"};
export function choices(f:CoverFacts):Design[]{
 const a=audiences.includes(f.audience as typeof audiences[number])?f.audience:"Adults",hard=["Hard","Expert"].includes(f.difficulty),logic=["sudoku","kakuro","nonogram"].includes(f.type),mystery=f.type==="secret-code";
 const list:Design["family"][]=a==="Children"?["illustrated-adventure","colorful-activity","illustrated-adventure"]:a==="Teenagers"?[mystery?"mystery-discovery":"contemporary-graphic","contemporary-graphic","mystery-discovery"]:a==="Seniors"?["high-readability","calm-relaxing","high-readability"]:a==="PuzzleEnthusiasts"?[hard?"elite-challenge":"modern-minimalist","premium-geometric","modern-minimalist"]:[hard&&logic?"elite-challenge":logic?"modern-minimalist":mystery?"mystery-discovery":f.difficulty==="Easy"?"calm-relaxing":"thematic-editorial","thematic-editorial","premium-geometric"];
 const density=a==="Children"?.65:a==="Teenagers"?.45:a==="Adults"?.3:a==="Seniors"?.15:.1;
 return list.map((family,variant)=>({mode:"smart",family,variant,badge:a==="Children"?"starburst":a==="Teenagers"?"capsule":"text",specBadge:a==="Children"?"triangle":"text",composition:f.type==="mixed"?"modular":a==="Children"?"integrated":logic||a==="PuzzleEnthusiasts"?"puzzle":"theme",font:a==="Children"||a==="Teenagers"?"bold":a==="Seniors"||logic?"sans":variant===1?"serif":"sans",density,showAudience:a==="Children"||a==="Teenagers",showDifficulty:true,showFeatures:true,series:""}));
}
export const coverColors={
 playful:[{bg:"#f9e8ac",fg:"#203c33",accent:"#d35031"},{bg:"#d6eff2",fg:"#233a54",accent:"#bd431c"},{bg:"#e7f2d0",fg:"#244b39",accent:"#ac4c20"}],
 graphic:[{bg:"#182f59",fg:"#ffffff",accent:"#7de6db"},{bg:"#f2cc59",fg:"#23273a",accent:"#7c3050"},{bg:"#eae1f5",fg:"#33294f",accent:"#874468"}],
 editorial:[{bg:"#f4efe4",fg:"#243a32",accent:"#8c552a"},{bg:"#e7ebf0",fg:"#223752",accent:"#a14c37"},{bg:"#183b38",fg:"#ffffff",accent:"#edc984"}],
 readable:[{bg:"#ffffff",fg:"#17283b",accent:"#185f74"},{bg:"#faf2dd",fg:"#25342e",accent:"#785122"},{bg:"#e8eef3",fg:"#17283b",accent:"#6e3f42"}],
 premium:[{bg:"#f6f3eb",fg:"#1b3535",accent:"#98622d"},{bg:"#203341",fg:"#faf7ee",accent:"#c9b184"},{bg:"#eceef2",fg:"#252b35",accent:"#5d6476"}]
} as const;
export function designColors(d:Design,f:CoverFacts){
 if(d.colors)return d.colors;if(d.mode==="reference"&&d.reference?.preserve.includes("colors"))return d.reference.colors;
 const group=d.family==="illustrated-adventure"||d.family==="colorful-activity"?"playful":d.family==="contemporary-graphic"||d.family==="mystery-discovery"?"graphic":d.family==="high-readability"?"readable":d.family==="premium-geometric"||d.family==="elite-challenge"||d.family==="modern-minimalist"?"premium":"editorial";
 const themeIndex=({animals:0,space:1,travel:2,food:0,sports:1} as Record<string,number>)[f.theme]??0;
 return coverColors[group][(themeIndex+d.variant)%3];
}
export function luminance(s:string){const c=[1,3,5].map(i=>parseInt(s.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2];}
export function contrast(a:string,b:string){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function readableColors(d:Design,f:CoverFacts){const p=designColors(d,f);return {...p,fg:contrast(p.bg,p.fg)>=4.5?p.fg:contrast(p.bg,"#000000")>=4.5?"#000000":"#ffffff"};}
