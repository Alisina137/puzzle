import PDFDocument from "pdfkit";
import {coverSchema,palettes,type CoverSpec,type WrapDimensions} from "@/lib/cover-contract";
import {fontBytes} from "./composer";
type TextBlock={text:string;x:number;y:number;width:number;height:number;size:number;align:"left"|"center"};
export function coverPlan(input:CoverSpec,width:number,height:number,wrap?:WrapDimensions,font=fontBytes()){
 const spec=coverSchema.parse(input),doc=new PDFDocument({autoFirstPage:false});doc.font(font);
 const frontX=wrap?.frontX??0,top=wrap?.bleed??0,w=wrap?.trimWidth??width,h=wrap?.trimHeight??height,margin=36,blocks:TextBlock[]=[];
 const add=(text:string,x:number,y:number,width:number,maxHeight:number,size:number,align:"left"|"center")=>{if(!text)return;doc.fontSize(size);const height=doc.heightOfString(text,{width,align});if(height>maxHeight||text.split(/\s+/).some(word=>doc.widthOfString(word)>width))throw Error("Cover text does not fit the safe area; reduce size or shorten text.");blocks.push({text,x,y,width,height,size,align});};
 try{const x=frontX+margin,tw=w-margin*2,y=top+h*(spec.preset==="minimal"?.27:.35);
 add(spec.title,x,y,tw,h*.27,spec.titleSize,spec.align);const end=y+(blocks.at(-1)?.height??0);add(spec.subtitle,x,end+16,tw,h*.18,spec.subtitleSize,spec.align);add(spec.author,x,top+h-margin-45,tw,45,spec.authorSize,spec.align);
 if(wrap){add(spec.blurb,wrap.backX+margin,top+margin+24,w-2*margin,wrap.barcode.y-top-margin-48,14,"left");if(spec.spineText){if(!wrap.spineTextAllowed)throw Error("Spine text is not safe for this page count or spine width.");doc.fontSize(9);if(doc.widthOfString(spec.title)>h-72||doc.currentLineHeight(true)>wrap.spine-9)throw Error("Spine text exceeds safe area");}}
 const colors=palettes[spec.palette];return {width,height,spec,wrap,colors,blocks,front:{x:frontX,y:top,w,h}};
 }finally{doc.end();}
}
export async function renderCover(spec:CoverSpec,width:number,height:number,wrap?:WrapDimensions):Promise<Buffer>{
 const font=fontBytes(),p=coverPlan(spec,width,height,wrap,font),doc=new PDFDocument({autoFirstPage:false,margin:0,info:{Title:spec.title+" — Cover"}}),chunks:Buffer[]=[];
 const ready=new Promise<Buffer>((resolve,reject)=>{doc.on("data",c=>chunks.push(c));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);});
 try{doc.addPage({size:[width,height],margin:0});doc.font(font);doc.rect(0,0,width,height).fill(p.colors.bg);
 const {x,y,w,h}=p.front;doc.save().rect(x,y,w,h).clip();doc.strokeColor(p.colors.accent).lineWidth(2);
 if(spec.preset==="illustrated-frame")doc.rect(x+20,y+20,w-40,h-40).stroke();else if(spec.preset==="typographic")doc.rect(x+36,y+h*.27,w-72,5).fill(p.colors.accent);
 if(spec.art!=="none"){const cy=y+h*.16,cx=x+w/2;doc.strokeColor(p.colors.accent).lineWidth(2);if(spec.art==="grid"){for(let i=0;i<4;i++)for(let j=0;j<4;j++)doc.rect(cx-40+i*20,cy-40+j*20,16,16).stroke();}else if(spec.art==="stars"){for(let i=0;i<5;i++){const xx=cx-52+i*26;doc.moveTo(xx-7,cy).lineTo(xx+7,cy).moveTo(xx,cy-7).lineTo(xx,cy+7).stroke();}}else{doc.circle(cx,cy,28).stroke().rect(cx-20,cy-20,40,40).stroke();}}
 doc.restore();doc.fillColor(p.colors.fg);for(const b of p.blocks)doc.fontSize(b.size).text(b.text,b.x,b.y,{width:b.width,align:b.align,lineBreak:true});
 if(wrap){doc.rect(wrap.barcode.x,wrap.barcode.y,wrap.barcode.w,wrap.barcode.h).fill("white");if(spec.spineText){doc.save().translate(wrap.spineX+wrap.spine/2,wrap.bleed+36).rotate(90).fillColor(p.colors.fg).fontSize(9);doc.text(spec.title,0,-doc.currentLineHeight(true)/2,{width:wrap.trimHeight-72,align:"center",lineBreak:false});doc.restore();}}
 doc.end();}catch(e){(doc as unknown as import("node:stream").Readable).destroy();throw e;}
 const result=await ready,s=result.toString("latin1"),box=s.match(/\/MediaBox\s*\[0\s+0\s+([\d.]+)\s+([\d.]+)\]/);if(!s.startsWith("%PDF-")||!s.includes("/FontFile2")||!box||Math.abs(Number(box[1])-width)>.01||Math.abs(Number(box[2])-height)>.01||(s.match(/\/Type\s*\/Page\b/g)||[]).length!==1||!s.slice(-1024).includes("%%EOF"))throw Error("Cover PDF failed artifact verification");return result;
}
