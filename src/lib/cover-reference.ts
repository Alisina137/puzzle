import type {z} from "zod";
import {referenceSchema,contrast} from "./smart-cover";
export type ReferenceSettings=z.infer<typeof referenceSchema>;
export function analyzeReferencePixels(rgba:Uint8ClampedArray,width:number,height:number,name:string):ReferenceSettings{
 if(width<16||height<16||width>512||height>512||rgba.length!==width*height*4)throw Error("Invalid reference image pixels");
 const bins=new Map<string,{n:number;r:number;g:number;b:number}>();
 for(let i=0;i<rgba.length;i+=4){if(rgba[i+3]<200)continue;const r=rgba[i],g=rgba[i+1],b=rgba[i+2],key=[r,g,b].map(v=>v>>5).join(",");const v=bins.get(key)??{n:0,r:0,g:0,b:0};v.n++;v.r+=r;v.g+=g;v.b+=b;bins.set(key,v);}
 const hex=(r:number,g:number,b:number)=>"#"+[r,g,b].map(v=>Math.round(v).toString(16).padStart(2,"0")).join("");
 const ranked=[...bins.values()].sort((a,b)=>b.n-a.n).map(v=>hex(v.r/v.n,v.g/v.n,v.b/v.n));if(!ranked.length)throw Error("Reference image is empty");
 const bg=ranked[0],fg=ranked.find(v=>contrast(bg,v)>=4.5)??(contrast(bg,"#000000")>=4.5?"#000000":"#ffffff"),accent=ranked.find(v=>v!==bg&&v!==fg&&contrast(bg,v)>1.6)??fg;
 // Estimate horizontal concentration of non-background pixels in the upper cover.
 // This is not OCR or reliable semantic layout recognition: the user confirms/edit regions.
 const rgb=[1,3,5].map(i=>parseInt(bg.slice(i,i+2),16)),rows:number[]=[];
 for(let y=0;y<height;y++){let count=0;for(let x=0;x<width;x++){const i=(y*width+x)*4;if(rgba[i+3]>200&&Math.abs(rgba[i]-rgb[0])+Math.abs(rgba[i+1]-rgb[1])+Math.abs(rgba[i+2]-rgb[2])>100)count++;}rows.push(count/width);}
 let best=.16,score=-1;for(let i=Math.floor(height*.10);i<Math.floor(height*.30);i++){const avg=rows.slice(i,Math.min(height,i+Math.floor(height*.13))).reduce((a,b)=>a+b,0);if(avg>score){score=avg;best=i/height;}}
 const y=Math.max(.12,Math.min(.24,best)),titleRows=rows.slice(Math.floor(y*height),Math.floor((y+.16)*height));const darkDensity=titleRows.reduce((a,b)=>a+b,0)/Math.max(1,titleRows.length);
 let sx=0,weight=0;for(let yy=Math.floor(y*height);yy<Math.floor((y+.16)*height);yy++)for(let x=0;x<width;x++){const i=(yy*width+x)*4;if(rgba[i+3]>200&&Math.abs(rgba[i]-rgb[0])+Math.abs(rgba[i+1]-rgb[1])+Math.abs(rgba[i+2]-rgb[2])>100){sx+=x;weight++;}}
 const align=weight&&sx/weight<width*.40?"left":"center";
 return referenceSchema.parse({match:"balanced",colors:{bg,fg,accent},title:{x:.075,y,w:.85,h:.19},visual:{x:.12,y:.49,w:.76,h:.32},subtitle:{x:.075,y:.36,w:.85,h:.10},header:{x:.075,y:.06,w:.85,h:.05},footer:{x:.075,y:.92,w:.85,h:.04},count:{x:.075,y:.85,w:.37,h:.06},specification:{x:.555,y:.85,w:.37,h:.06},back:{x:.075,y:.13,w:.85,h:.58},font:darkDensity>.4?"bold":"sans",align,preserve:["layout","colors","typography"],sourceName:name.slice(0,120)});
}
