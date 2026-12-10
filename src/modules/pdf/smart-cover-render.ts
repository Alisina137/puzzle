import type {CoverSpec,WrapDimensions} from "@/lib/cover-contract";
import {readableColors,audienceLabel,puzzleNames,contrast,type CoverFacts,type Design} from "@/lib/smart-cover";
import type {RenderBlock,LayoutPlan} from "@/lib/composer-contract";
import {drawPuzzleBlock,fontBytes} from "./composer";
import PDFDocument from "pdfkit";
import {coverFont} from "./cover-fonts";
export type CoverVisual={block:RenderBlock;layout:LayoutPlan;type:string};
export type CoverContent={facts:CoverFacts;visuals:CoverVisual[];availableSamples?:{number:number;type:string}[];artwork?:{png:Buffer;width:number;height:number;id:string};templateArtwork?:{png:Buffer;width:number;height:number;id:string}};
type Region={x:number;y:number;w:number;h:number};
type Line={text:string;x:number;y:number;width:number;size:number;align:"left"|"center";font:"sans"|"serif"|"bold";height:number;characterSpacing?:number;lineGap?:number};
function themeArt(doc:PDFKit.PDFDocument,theme:string,x:number,y:number,w:number,h:number,accent:string,bg:string,fg:string,playful:boolean){
 doc.save().translate(x,y).scale(w/100,h/100);doc.lineWidth(1.2);
 if(theme==="animals"){doc.ellipse(50,76,48,16).fill(accent);doc.circle(30,34,16).fill(accent);doc.circle(70,34,16).fill(accent);doc.ellipse(50,55,34,30).fill(fg);doc.ellipse(50,64,21,16).fill(bg);doc.circle(37,50,3).fill(bg);doc.circle(63,50,3).fill(bg);doc.ellipse(50,58,5,3).fill(accent);if(playful)doc.moveTo(42,67).quadraticCurveTo(50,73,58,67).strokeColor(accent).stroke();}
 else if(theme==="space"){doc.circle(65,34,22).fill(accent);doc.save().rotate(-25,{origin:[65,34]}).ellipse(65,34,35,9).strokeColor(fg).stroke().restore();doc.moveTo(19,72).quadraticCurveTo(16,39,40,21).quadraticCurveTo(53,51,36,77).closePath().fill(fg);doc.circle(34,45,7).fill(bg);doc.moveTo(20,74).lineTo(11,90).lineTo(33,79).closePath().fill(accent);}
 else if(theme==="travel"||theme==="nature"){doc.circle(77,22,12).fill(accent);doc.moveTo(0,86).lineTo(35,23).lineTo(68,86).closePath().fill(fg);doc.moveTo(38,86).lineTo(72,43).lineTo(100,86).closePath().fill(accent);doc.moveTo(25,40).lineTo(35,23).lineTo(45,41).lineTo(35,35).closePath().fill(bg);}
 else if(theme==="food"){doc.circle(43,57,27).fill(accent);doc.circle(62,57,27).fill(accent);doc.moveTo(50,35).quadraticCurveTo(43,15,65,12).quadraticCurveTo(72,33,50,35).fill(fg);doc.moveTo(50,37).lineTo(48,20).strokeColor(fg).stroke();}
 else if(theme==="sports"){doc.circle(50,50,38).fill(accent);doc.circle(50,50,38).strokeColor(fg).stroke();doc.polygon([50,34],[65,45],[59,63],[41,63],[35,45]).fill(fg);for(const [x,y,u,v] of [[50,34,50,12],[65,45,85,38],[59,63,73,80],[41,63,27,80],[35,45,15,38]])doc.moveTo(x,y).lineTo(u,v).strokeColor(fg).stroke();}
 else {doc.circle(50,50,32).strokeColor(accent).stroke();doc.rect(24,24,52,52).strokeColor(fg).stroke();doc.moveTo(18,50).lineTo(82,50).moveTo(50,18).lineTo(50,82).strokeColor(accent).stroke();}
 doc.restore();
}
function fontFor(doc:PDFKit.PDFDocument,font:Line["font"],bytes:Buffer){
 doc.font(font==="sans"?bytes:coverFont(font));return doc;
}
function badge(doc:PDFKit.PDFDocument,text:string,kind:Design["badge"],r:Region,fg:string,accent:string,font:Buffer){
 if(!text||kind==="hidden")return;doc.save();const {x,y,w,h}=r;const cx=x+w/2,cy=y+h/2;doc.fillColor(accent).strokeColor(fg);
 if(kind==="starburst"){const points=Array.from({length:24},(_,i)=>{const a=i*Math.PI/12-Math.PI/2,k=i%2?.78:1;return [cx+Math.cos(a)*w*.48*k,cy+Math.sin(a)*h*.48*k] as [number,number]});doc.polygon(...points).fill();}
 else if(kind==="triangle")doc.polygon([cx,y],[x+w,y+h],[x,y+h]).fill();
 else if(kind==="circle")doc.ellipse(cx,cy,w*.49,h*.49).fill();
 else if(kind==="capsule")doc.roundedRect(x,y,w,h,h/2).fill();
 else if(kind==="ribbon")doc.polygon([x,y],[x+w,y],[x+w-h*.2,cy],[x+w,y+h],[x,y+h],[x+h*.2,cy]).fill();
 else if(kind==="rectangle")doc.rect(x,y,w,h).fill();
 else if(kind==="outline")doc.rect(x,y,w,h).stroke();
 const plain=kind==="text"||kind==="outline";let size=Math.min(14,h*.30);doc.font(font).fontSize(size);
 const usable=kind==="triangle"?w*.46:w*.76;while(doc.widthOfString(text)>usable&&size>6){size-=.5;doc.fontSize(size);}
 if(doc.widthOfString(text)>usable){doc.restore();throw Error("Cover badge does not fit; choose a different badge.");}
 doc.fillColor(plain?fg:(contrast(accent,"#000000")>=4.5?"#000000":"#ffffff")).text(text,cx-doc.widthOfString(text)/2,cy-doc.currentLineHeight()/2+(kind==="triangle"?h*.19:0),{lineBreak:false});doc.restore();
}
export function smartPlan(spec:CoverSpec,width:number,height:number,content:CoverContent,wrap?:WrapDimensions){
 const d=spec.design;if(!d)throw Error("Cover design is missing");const f=content.facts,colors=readableColors(d,f),w=wrap?.trimWidth??width,h=wrap?.trimHeight??height,ox=wrap?.frontX??0,oy=wrap?.bleed??0;
 const playful=d.family==="illustrated-adventure"||d.family==="colorful-activity",premium=["modern-minimalist","premium-geometric","elite-challenge"].includes(d.family),safe=.075,lines:Line[]=[],font=fontBytes(),doc=new PDFDocument({autoFirstPage:false});doc.resume();
 const reference=d.mode==="reference"?d.reference:undefined,ref=reference?.preserve.includes("layout")&&reference.match!=="loose"?reference:undefined;
 const chooseRegion=(base:Region,other?:Region,manual?:Region):Region=>{if(manual)return manual;if(!ref||!other)return base;const a=ref.match==="close"?1:.55;return {x:base.x*(1-a)+other.x*a,y:base.y*(1-a)+other.y*a,w:base.w*(1-a)+other.w*a,h:base.h*(1-a)+other.h*a};};
 const titleFont=reference?.preserve.includes("typography")?reference.font??d.font:d.font;
 const region=(r:Region)=>({x:ox+r.x*w,y:oy+r.y*h,w:r.w*w,h:r.h*h});
 const titleRegion=region(chooseRegion({x:safe,y:playful?.12:premium?.15:d.family==="high-readability"?.125:.14,w:1-safe*2,h:playful?.20:.27} ,ref?.title,d.positions?.title));
 const visualRegion=region(chooseRegion({x:playful?.085:d.variant%3===2?.075:.12,y:playful?.43:.48,w:playful?.83:d.variant%3===2?.85:.76,h:playful?.42:.32} ,ref?.visual,d.positions?.visual));
 const add=(text:string,r:Region,preferred:number,min:number,fontStyle:Line["font"],align:Line["align"],characterSpacing=0,lineGap=0)=>{if(!text)return;let size=preferred;let height=0;while(size>=min){fontFor(doc,fontStyle,font).fontSize(size);height=doc.heightOfString(text,{width:r.w,align,characterSpacing,lineGap});if(height<=r.h&&text.split(/\s+/).every(t=>doc.widthOfString(t,{characterSpacing})<=r.w))break;size--;}if(size<min)throw Error("Cover text does not fit; shorten text or change layout.");lines.push({text,x:r.x,y:r.y,width:r.w,size,align,font:fontStyle,height,characterSpacing,lineGap});};
 try{const align=reference?.preserve.includes("typography")?reference.align:spec.align;
 add([d.series||puzzleNames[f.type]||"Puzzle collection",d.showAudience?audienceLabel(f.audience):"",d.showDifficulty?f.difficulty:""].filter(Boolean).join(" · ").toUpperCase(),region(chooseRegion({x:safe,y:.06,w:.85,h:.05} ,ref?.header,d.positions?.header)),Math.min(15,w*.035),9,"sans",align);
 add(spec.title,titleRegion,Math.min(spec.titleSize,w*.14),22,titleFont,align,d.letterSpacing??0,d.lineGap??0);
 const titleEnd=lines.at(-1)!.y+lines.at(-1)!.height;const subtitleY=Math.max(titleEnd+8,oy+h*.335);const subtitleRegion=ref?.subtitle||d.positions?.subtitle?region(chooseRegion({x:safe,y:Math.max(.335,(titleEnd+8-oy)/h),w:.85,h:Math.max(.04,(visualRegion.y-subtitleY-8)/h)},ref?.subtitle,d.positions?.subtitle)):{x:titleRegion.x,y:subtitleY,w:titleRegion.w,h:visualRegion.y-subtitleY-8};if(spec.subtitle){if(subtitleRegion.y<titleEnd+2||subtitleRegion.y+subtitleRegion.h>visualRegion.y)throw Error("Cover subtitle overlaps the title or puzzle area.");add(spec.subtitle,subtitleRegion,spec.subtitleSize,10,"sans",align);}
 if(titleEnd>visualRegion.y-6||visualRegion.y+visualRegion.h>oy+h*.85+1)throw Error("Cover title, visual or footer areas overlap; adjust reference regions.");
 const facts=[d.showFeatures&&f.solutions?"Solutions included":"",d.showFeatures&&f.largePrint?"Large print":"",spec.author].filter(Boolean).join(" · ");
 add(facts,region(chooseRegion({x:safe,y:.92,w:.85,h:.04} ,ref?.footer,d.positions?.footer)),Math.min(spec.authorSize,14),8,"sans",align);
 if(wrap){const br=chooseRegion({x:safe,y:.13,w:.85,h:.58} ,ref?.back,d.positions?.back);const back={x:wrap.backX+w*br.x,y:oy+h*br.y,w:w*br.w,h:Math.min(h*br.h,wrap.barcode.y-(oy+h*br.y)-20)};const desc=[spec.blurb,f.verified?String(f.count)+" "+(puzzleNames[f.type]??"puzzle")+" puzzles":"",f.specification,f.solutions?"Solutions included":"",f.largePrint?"Large print":""].filter(Boolean).join("\n\n");add(desc,back,16,11,"sans","left");if(spec.spineText){fontFor(doc,"sans",font).fontSize(9);if(!wrap.spineTextAllowed||doc.widthOfString(spec.title)>h-72||doc.currentLineHeight(true)>wrap.spine-9)throw Error("Spine text exceeds safe area");}}
 const countRegion=region(chooseRegion({x:.075,y:.85,w:.37,h:.06} ,ref?.count,d.positions?.count)),specRegion=region(chooseRegion({x:.555,y:.85,w:.37,h:.06} ,ref?.specification,d.positions?.specification));const overlap=(a:Region,b:Region)=>a.x<b.x+b.w-.01&&a.x+a.w>b.x+.01&&a.y<b.y+b.h-.01&&a.y+a.h>b.y+.01;const textRegions=lines.filter(t=>t.x>=ox).map(t=>({x:t.x,y:t.y,w:t.width,h:t.height}));if(textRegions.some((r,i)=>textRegions.slice(i+1).some(t=>overlap(r,t))||overlap(r,visualRegion)||f.verified&&(overlap(r,countRegion)||overlap(r,specRegion)))||f.verified&&(overlap(visualRegion,countRegion)||overlap(visualRegion,specRegion)||overlap(countRegion,specRegion)))throw Error("Cover elements overlap; adjust the reference regions.");return {width,height,front:{x:ox,y:oy,w,h},wrap,colors,lines,visualRegion,titleRegion,countRegion,specRegion,playful,premium,design:d,facts:f};
 }finally{doc.end();}
}
export async function renderSmartCover(spec:CoverSpec,width:number,height:number,content:CoverContent,wrap?:WrapDimensions){
 const p=smartPlan(spec,width,height,content,wrap),font=fontBytes(),doc=new PDFDocument({autoFirstPage:false,margin:0,info:{Title:spec.title}}),chunks:Buffer[]=[];
 const complete=new Promise<Buffer>((resolve,reject)=>{doc.on("data",c=>chunks.push(c));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject)});
 try{doc.addPage({size:[width,height],margin:0});doc.rect(0,0,width,height).fill(p.colors.bg);const {x,y,w,h}=p.front,d=p.design,f=p.facts,v=p.visualRegion,ref=d.mode==="reference"?d.reference:undefined;
 if(content.templateArtwork){const a=content.templateArtwork;if(wrap&&Math.min(a.width/w,a.height/h)*72<300)throw Error("Artwork resolution below 300 DPI at print size; use a higher-resolution template.");doc.save().rect(x,y,w,h).clip().image(a.png,x,y,{cover:[w,h],align:"center",valign:"center"}).restore();const regions=[...p.lines.filter(l=>l.x>=x).map(l=>({x:l.x-3,y:l.y-3,w:l.width+6,h:l.height+6})),p.titleRegion,p.visualRegion,p.countRegion,p.specRegion];for(const r of regions)doc.rect(r.x,r.y,r.w,r.h).fill(p.colors.bg);}

 if(p.playful&&!content.templateArtwork){doc.save().rect(x,y,w,h).clip();doc.opacity(.16);themeArt(doc,f.theme,x-w*.12,y+h*.29,w*.72,h*.52,p.colors.accent,p.colors.bg,p.colors.fg,true);doc.opacity(.15);themeArt(doc,f.theme,x+w*.53,y+h*.32,w*.56,h*.57,p.colors.accent,p.colors.bg,p.colors.fg,true);doc.opacity(1);doc.circle(x+w*.025,y+h*.39,w*.09).fill(p.colors.accent);doc.circle(x+w*.985,y+h*.80,w*.11).fill(p.colors.accent);doc.restore();}
 else if(d.family==="premium-geometric"){doc.rect(x+w*.035,y+h*.035,w*.93,h*.93).strokeColor(p.colors.accent).lineWidth(1).stroke();}
 else if(d.family==="elite-challenge"||d.family==="contemporary-graphic"){doc.rect(x+w*.075,y+h*.105,w*.85,3).fill(p.colors.accent);}
 else if(d.family==="thematic-editorial"||d.family==="high-readability")doc.rect(x+w*.075,y+h*.105,w*.85,.8).fill(p.colors.accent);
 const density=ref?.preserve.includes("artwork")?ref.artDensity??d.density:d.density;const artShare=d.composition==="theme"?Math.max(.32,density):d.composition==="integrated"?Math.min(.45,density):density*.34;
 const artW=spec.art==="none"&&!content.artwork?0:v.w*artShare;
 if(artW>8){if(content.artwork){const a=content.artwork,ah=v.h*.65,scale=Math.min(artW/a.width,ah/a.height);if(wrap&&72/scale<300)throw Error("Artwork resolution below 300 DPI at print size; select a larger image or reduce its size.");doc.image(a.png,v.x+v.w-artW,v.y+v.h*.16,{fit:[artW,ah],align:"center",valign:"center"});}else if(spec.art==="grid"){doc.save().strokeColor(p.colors.accent).lineWidth(1.2);const cell=Math.min(artW,v.h*.65)/5;for(let i=0;i<4;i++)for(let j=0;j<4;j++)doc.rect(v.x+v.w-artW+cell*.5+j*cell,v.y+v.h*.16+cell*.5+i*cell,cell*.8,cell*.8).stroke();doc.restore();}else if(spec.art==="stars"){doc.save().strokeColor(p.colors.accent).lineWidth(2);for(let i=0;i<3;i++){const cx=v.x+v.w-artW/2,cy=v.y+v.h*(.28+i*.18),r=Math.min(artW*.22,v.h*.065);doc.moveTo(cx-r,cy).lineTo(cx+r,cy).moveTo(cx,cy-r).lineTo(cx,cy+r).stroke();}doc.restore();}else themeArt(doc,f.theme,v.x+v.w-artW,v.y+v.h*.16,artW,v.h*.65,p.colors.accent,p.colors.bg,p.colors.fg,p.playful);}
 const samples=content.visuals.slice(0,d.composition==="modular"||f.type==="mixed"?4:1),area={x:v.x,y:v.y,w:v.w-artW-4,h:v.h};
 if(samples.length){const cols=samples.length>1?2:1,rows=Math.ceil(samples.length/cols);for(let i=0;i<samples.length;i++){const sample=samples[i],b=sample.block,box={x:area.x+i%cols*area.w/cols,y:area.y+Math.floor(i/cols)*area.h/rows,w:area.w/cols-5,h:area.h/rows-5};const cropW=b.box.w;const gridEnd=b.gridY+b.grid.length*b.cell;const end=b.crossword?b.crossword.clueY+b.crossword.clues.length*b.crossword.clueStep:b.scramble?b.gridY+b.scramble.rows.length*b.scramble.rowHeight:b.secretCode?b.gridY+30+b.secretCode.rows.length*b.secretCode.rowHeight:gridEnd;const cropH=Math.max(40,Math.min(b.box.h,end-b.box.y+12));const scale=Math.min(box.w/cropW,box.h/cropH),drawX=box.x+(box.w-cropW*scale)/2,drawY=box.y+(box.h-cropH*scale)/2;doc.save().roundedRect(box.x,box.y,box.w,box.h,5).fill("#ffffff");doc.rect(box.x,box.y,box.w,box.h).clip().translate(drawX-b.box.x*scale,drawY-b.box.y*scale).scale(scale);doc.font(font).fillColor("#17202a").strokeColor("#17202a").lineWidth(sample.layout.line);drawPuzzleBlock(doc,sample.type==="word-search"&&d.highlightWords!==false&&b.paths.length?{...b,answer:true,paths:b.paths.slice(0,2)}:b,sample.layout);doc.restore();}}
 else if(artW===0)themeArt(doc,f.theme,v.x,v.y,v.w,v.h,p.colors.accent,p.colors.bg,p.colors.fg,p.playful);
 if(f.verified){badge(doc,String(f.count)+" PUZZLES",ref?.preserve.includes("badges")?ref.badge??d.badge:d.badge,p.countRegion,p.colors.fg,p.colors.accent,font);badge(doc,f.specification,ref?.preserve.includes("badges")?ref.specBadge??d.specBadge:d.specBadge,p.specRegion,p.colors.fg,p.colors.accent,font);}
 for(const line of p.lines)fontFor(doc,line.font,font).fontSize(line.size).fillColor(p.colors.fg).text(line.text,line.x,line.y,{width:line.width,align:line.align,characterSpacing:line.characterSpacing??0,lineGap:line.lineGap??0});
 if(wrap){doc.rect(wrap.barcode.x,wrap.barcode.y,wrap.barcode.w,wrap.barcode.h).fill("white");if(spec.spineText){doc.save().translate(wrap.spineX+wrap.spine/2,wrap.bleed+36).rotate(90).font(font).fontSize(9).fillColor(p.colors.fg);doc.text(spec.title,0,-doc.currentLineHeight(true)/2,{width:wrap.trimHeight-72,align:"center",lineBreak:false});doc.restore();}}
 doc.end();}catch(e){doc.end();await complete.catch(()=>{});throw e;}
 const pdf=await complete,s=pdf.toString("latin1"),box=s.match(/\/MediaBox\s*\[0\s+0\s+([\d.]+)\s+([\d.]+)\]/);if(!box||Math.abs(Number(box[1])-width)>.01||Math.abs(Number(box[2])-height)>.01||(s.match(/\/Type\s*\/Page\b/g)||[]).length!==1||!s.includes("/FontFile2")||!s.slice(-1024).includes("%%EOF"))throw Error("Cover PDF validation failed");return pdf;
}

export async function renderBackCover(spec:CoverSpec,width:number,height:number,content:CoverContent){
 const d=spec.design;if(!d)throw Error("Cover design required");const c=readableColors(d,content.facts),font=fontBytes(),doc=new PDFDocument({autoFirstPage:false,margin:0}),chunks:Buffer[]=[];
 const ready=new Promise<Buffer>((resolve,reject)=>{doc.on("data",c=>chunks.push(c));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject)});
 doc.addPage({size:[width,height],margin:0});doc.rect(0,0,width,height).fill(c.bg);const margin=width*.09,w=width-2*margin;
 const f=content.facts,text=[spec.blurb,f.verified?f.count+" "+(puzzleNames[f.type]??"puzzle")+" puzzles":"",f.specification,f.solutions?"Solutions included":"",f.largePrint?"Large print":""].filter(Boolean).join("\n\n");
 doc.font(coverFont(d.font)).fontSize(20);const heading=d.series||spec.title;let size=20;while(doc.heightOfString(heading,{width:w})>height*.16&&size>11)doc.fontSize(--size);if(doc.heightOfString(heading,{width:w})>height*.16){doc.end();await ready;throw Error("Back cover title does not fit");}
 doc.fillColor(c.fg).text(heading,margin,height*.08,{width:w});doc.rect(margin,height*.27,w,2).fill(c.accent);doc.font(font).fontSize(15);size=15;while(doc.heightOfString(text,{width:w})>height*.49&&size>10)doc.fontSize(--size);if(doc.heightOfString(text,{width:w})>height*.49){doc.end();await ready;throw Error("Back cover text does not fit; shorten the blurb.");}doc.fillColor(c.fg).text(text,margin,height*.31,{width:w});
 themeArt(doc,f.theme,margin,height*.83,width*.15,height*.12,c.accent,c.bg,c.fg,false);doc.end();const pdf=await ready,s=pdf.toString("latin1");if(!s.includes("/FontFile2")||(s.match(/\/Type\s*\/Page\b/g)||[]).length!==1||!s.slice(-1024).includes("%%EOF"))throw Error("Back cover PDF validation failed");return pdf;
}
