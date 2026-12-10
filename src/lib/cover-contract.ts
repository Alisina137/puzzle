import {z} from "zod";
import {designSchema} from "./smart-cover";
export const coverPresets=["typographic","illustrated-frame","minimal"] as const;
export const coverSchema=z.object({version:z.literal(1),preset:z.enum(coverPresets),title:z.string().trim().min(1).max(120),subtitle:z.string().trim().max(160),author:z.string().trim().max(100),blurb:z.string().trim().max(1500),palette:z.enum(["navy","forest","plum","sand","mono"]),align:z.enum(["left","center"]),titleSize:z.number().min(22).max(60),subtitleSize:z.number().min(12).max(24),authorSize:z.number().min(12).max(24),spineText:z.boolean(),art:z.enum(["none","geometric","grid","stars"]),design:designSchema.optional()}).strict();
export type CoverSpec=z.infer<typeof coverSchema>;
export const defaultCover=(title:string,author=""):CoverSpec=>({version:1,preset:"typographic",title:title.slice(0,120),subtitle:"",author:author.slice(0,100),blurb:"",palette:"navy",align:"center",titleSize:42,subtitleSize:18,authorSize:16,spineText:false,art:"geometric"});
export const palettes={navy:{bg:"#14273f",fg:"#ffffff",accent:"#e9bc68"},forest:{bg:"#16443b",fg:"#ffffff",accent:"#c3df9d"},plum:{bg:"#442746",fg:"#ffffff",accent:"#f2c4ab"},sand:{bg:"#f3e6cf",fg:"#30271f",accent:"#9a633c"},mono:{bg:"#ffffff",fg:"#161616",accent:"#555555"}} as const;
export const printProfileSchema=z.object({profile:z.literal("kdp-paperback-bw-v1"),paper:z.enum(["white","cream"]),interiorId:z.string().regex(/^studio-[a-f0-9]{48}$/),calculatorConfirmed:z.literal(true),calculatorWidth:z.number().positive().max(30),calculatorHeight:z.number().positive().max(20)}).strict();
export type PrintProfile=z.infer<typeof printProfileSchema>;
export const PRINT_SOURCE={url:"https://kdp.amazon.com/en_US/help/topic/G201953020",barcode:"https://kdp.amazon.com/en_US/help/topic/G5HDYGP4BXLX4RUW",calculator:"https://kdp.amazon.com/cover-templates",checked:"2026-12-10"} as const;
export function wrapDimensions(trimWidth:number,trimHeight:number,pageCount:number,paper:"white"|"cream"){
 if(!Number.isInteger(pageCount)||pageCount<24||pageCount>800||pageCount%2!==0)throw Error("Use an even-page verified print interior (24–800 pages) and confirm the calculator supports the selected trim/paper.");
 if(!Number.isFinite(trimWidth)||!Number.isFinite(trimHeight)||trimWidth<432||trimWidth>612||trimHeight<648||trimHeight>792)throw Error("Unsupported trim for this paperback profile");
 const bleed=9,spine=pageCount*(paper==="white"?.002252:.0025)*72,width=2*trimWidth+spine+2*bleed,height=trimHeight+2*bleed;
 return {width,height,trimWidth,trimHeight,spine,bleed,pageCount,paper,backX:bleed,spineX:bleed+trimWidth,frontX:bleed+trimWidth+spine,barcode:{x:bleed+trimWidth-18-144,y:bleed+trimHeight-18-86.4,w:144,h:86.4},spineTextAllowed:pageCount>=80&&spine>9+7};
}
export type WrapDimensions=ReturnType<typeof wrapDimensions>;
export function confirmCalculator(d:WrapDimensions,p:PrintProfile){if(Math.abs(d.width/72-p.calculatorWidth)>.005||Math.abs(d.height/72-p.calculatorHeight)>.005)throw Error("Calculator dimensions do not match the verified interior and selected paper.");}
export const marketingSchema=z.object({interiorId:z.string().regex(/^studio-[a-f0-9]{48}$/),pages:z.array(z.number().int().min(1).max(800)).min(3).max(5).refine(v=>new Set(v).size===v.length,"Choose distinct pages"),longEdge:z.union([z.literal(1200),z.literal(1800),z.literal(2400)]),watermark:z.boolean(),format:z.enum(["png","jpeg"]).default("png"),mockups:z.array(z.enum(["standing","flat-lay","open-book","collage"])).max(4).refine(a=>new Set(a).size===a.length).default([])}).strict();
export type MarketingSpec=z.infer<typeof marketingSchema>;
