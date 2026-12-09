import PDFDocument from "pdfkit";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {sizes,planSchema,type LayoutPlan,type DocumentPlan,type Page,type RenderBlock} from "@/lib/composer-contract";
import {mazeSegments,type MazePayload,type MazeAnswer} from "@/lib/engines/maze";
import {validatePuzzle,puzzleIdentity} from "@/lib/book-integrity";
export type SourceSlot={id:string;puzzleId:string;versionId:string;versionPuzzleId:string;number:number;data:unknown;answer:unknown;valid:boolean;type:string;qualityScore?:number};
export type SourceBook={title:string;revision:string;count:number;status:string;rights:boolean;slots:SourceSlot[]};
export const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
export function fontBytes(){
 const choices=[process.env.PUZZLE_PRINT_FONT,process.platform==="win32"?path.join(process.env.WINDIR||"C:\\Windows","Fonts","arial.ttf"):undefined,"/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].filter((p):p is string=>!!p);
 for(const f of choices){try{
  const bytes=fs.readFileSync(f);
  if(bytes.length>10000000||bytes.length<12||bytes.readUInt32BE(0)!==0x00010000)throw Error("Invalid TTF");
  let permitted=false;
  for(let i=0;i<bytes.readUInt16BE(4);i++){const o=12+i*16;if(o+16>bytes.length)break;if(bytes.toString("ascii",o,o+4)==="OS/2"){const start=bytes.readUInt32BE(o+8),length=bytes.readUInt32BE(o+12);if(start+length>bytes.length||length<10)break;const flags=bytes.readUInt16BE(start+8);permitted=!(flags&(0x0002|0x0100|0x0200));break;}}
  if(!permitted)throw Error("Font does not permit this embedding mode");
  return bytes;
 }catch{if(process.env.PUZZLE_PRINT_FONT)throw Error("Configured font is not an eligible embeddable TTF");}}
 throw Error("No approved local print font found. Configure PUZZLE_PRINT_FONT with a licensed embeddable TTF.");
}
type Grid={grid:string[][];words:string[];engine?:string;displayWords?:{display:string}[];settings?:{caseStyle?:string}};
type Paths={words:RenderBlock["paths"]};
export function compose(book:SourceBook,input:LayoutPlan,font=fontBytes()):DocumentPlan{
 const layout=planSchema.parse(input),[width,height]=sizes[layout.size],errors:string[]=[],warnings:string[]=[];
 const result:DocumentPlan={width,height,layout,title:book.title,revision:book.revision,pages:[],answerPages:[],errors,warnings,fontHash:createHash("sha256").update(font).digest("hex"),sourceDigest:digest(book),answerRefs:book.slots.map(s=>({number:s.number,versionId:s.versionId,digest:digest(s.answer)})),profileVersion:1};
 if(!["ready","exported"].includes(book.status)||book.slots.length!==book.count||!book.count)errors.push("Project must be complete and ready.");
 if(!book.rights)errors.push("Resource rights review required.");
 if(layout.answers==="none")warnings.push("No answer pages will be included; canonical answers are still checked.");
 if(layout.purpose==="print"&&layout.answers==="separate")warnings.push("Separate answer file is not part of the printed interior.");
 if(layout.purpose==="print"&&(layout.size==="A4"||layout.size==="Letter"))warnings.push("Verify your publisher accepts this trim size.");
 const low=book.slots.filter(s=>s.qualityScore!==undefined&&s.qualityScore<50).map(s=>s.number);if(low.length)warnings.push("Review low quality scores for puzzles "+low.join(", ")+".");
 const seen=new Set<string>();
 for(let i=0;i<book.slots.length;i++){const s=book.slots[i];const k=puzzleIdentity(s.data);if(s.number!==i+1||s.puzzleId!==s.versionPuzzleId||!s.valid||validatePuzzle(s.data,s.answer,s.type).length)errors.push("Puzzle "+(i+1)+": invalid content, numbering or answer.");if(seen.has(k))errors.push("Puzzle "+(i+1)+": duplicate grid.");seen.add(k);}
 if(errors.length)return result;
 const doc=new PDFDocument({autoFirstPage:false});doc.font(font);
 // Use actual embedded font metrics for every line and cell.
 const lineH=(size:number)=>{doc.fontSize(size);return doc.currentLineHeight(true)+2;};
 const measure=(text:string,size:number)=>{doc.fontSize(size);return doc.widthOfString(text);};
 const wrap=(text:string,size:number,w:number)=>{const out:string[]=[];for(const paragraph of text.split(/\r?\n/)){let line="";for(const word of paragraph.split(/\s+/).filter(Boolean)){if(measure(word,size)>w)throw Error("Text too wide for page");const next=line?line+" "+word:word;if(measure(next,size)>w){out.push(line);line=word;}else line=next;}out.push(line);}return out;};
 const left=(page:number)=>layout.margin+(layout.purpose==="print"&&page%2===1?layout.gutter:0);
 const w=width-2*layout.margin-(layout.purpose==="print"?layout.gutter:0),h=height-2*layout.margin-(layout.numbering?22:0);
 const newPage=(pages:Page[],kind:Page["kind"])=>{const p:Page={kind,number:pages.length+1,marginLeft:left(pages.length+1),blocks:[]};pages.push(p);return p;};
 const renderGroup=(pages:Page[],slots:SourceSlot[],answer:boolean)=>{
 const page=newPage(pages,answer?"answers":"puzzles"),cols=layout.density===4?2:1,rows=layout.density===1?1:2,gap=12,bw=(w-(cols-1)*gap)/cols,bh=(h-(rows-1)*gap)/rows;
 for(let i=0;i<slots.length;i++){const s=slots[i],d=s.data as Grid,a=s.answer as Paths,x=page.marginLeft+(i%cols)*(bw+gap),y=layout.margin+Math.floor(i/cols)*(bh+gap);
 if(s.type==="maze"){
 try{const maze=s.data as MazePayload,lines=wrap(answer?"Follow the marked solution route.":"Follow the open passages from Start to Finish.",layout.body,bw-8),top=lineH(layout.titleSize)+lines.length*lineH(layout.body)+lineH(layout.body)+14;
 const cell=Math.floor(Math.min((bw-4)/maze.settings.cols,(bh-top-lineH(layout.body)-8)/maze.settings.rows,36)*100)/100;
 if(cell<(layout.largePrint?18:8.64))throw Error("Maze cells cannot fit at the selected minimum size");
 if(measure("Start (left)",layout.body)>bw||measure("Finish (right)",layout.body)>bw)throw Error("Endpoint labels do not fit");
 page.blocks.push({maze:{data:maze,...(answer?{answer:s.answer as MazeAnswer}:{})},number:s.number,label:(answer?"Solution ":"Maze ")+s.number,grid:[],words:[],paths:[],box:{x,y,w:bw,h:bh},gridX:x+(bw-maze.settings.cols*cell)/2,gridY:y+top,cell,lines,answer,versionId:s.versionId});
 }catch(e){errors.push("Page "+page.number+", maze "+s.number+": "+(e instanceof Error?e.message:"Layout does not fit")+". Choose fewer puzzles per page or a larger size.");}continue;
 }
 const grid=d.settings?.caseStyle==="lower"?d.grid.map(r=>r.map(c=>c.toLowerCase())):d.grid;
 const words=d.displayWords?.map(e=>e.display)||d.words;
 try{const lines=answer?[]:wrap(words.join(" · "),layout.body,bw-8);
 if(measure((answer?"Solution ":"Puzzle ")+s.number,layout.titleSize)>bw-8)throw Error("Puzzle heading does not fit");
 const titleH=lineH(layout.titleSize),wordsH=lines.length*lineH(layout.body),top=titleH+wordsH+12;
 const cell=Math.floor(Math.min((bw-4)/grid[0].length,(bh-top-5)/grid.length,36)*100)/100;
 const minimum=Math.max(layout.cellText*1.42,measure("W",layout.cellText)+4,lineH(layout.cellText)+2);
 if(cell<minimum)throw Error("Grid or word bank cannot fit at minimum readable size");
 page.blocks.push({number:s.number,label:(answer?"Solution ":"Puzzle ")+s.number,grid,words,paths:answer?a.words:[],box:{x,y,w:bw,h:bh},gridX:x+(bw-grid[0].length*cell)/2,gridY:y+top,cell,lines,answer,versionId:s.versionId});
 }catch(e){errors.push("Page "+page.number+", puzzle "+s.number+": "+(e instanceof Error?e.message:"Layout does not fit")+". Choose fewer puzzles per page or a larger size.");}
 }};
 try{
 if(w<100||h<100)throw Error("Margins leave insufficient content space");
 if(layout.front){const page=newPage(result.pages,"title");let y=layout.margin+16;page.lines=[];for(const [t,size] of [[book.title,layout.titleSize],[layout.author,layout.body],[layout.instructions,layout.body]] as const){if(!t)continue;for(const text of wrap(t,size,w)){page.lines.push({text,size,y});y+=lineH(size);}y+=14;}if(y>height-layout.margin-22)errors.push("Front matter does not fit.");}
 for(let i=0;i<book.slots.length;i+=layout.density){const group=book.slots.slice(i,i+layout.density);renderGroup(result.pages,group,false);if(layout.answers==="after")renderGroup(result.pages,group,true);}
 if(layout.answers==="back"||layout.answers==="separate")for(let i=0;i<book.slots.length;i+=layout.density)renderGroup(layout.answers==="back"?result.pages:result.answerPages,book.slots.slice(i,i+layout.density),true);
 if(layout.purpose==="print"){if(layout.line<.75)errors.push("Print grid lines must be at least 0.75 pt.");const n=result.pages.length;if(n<24||n>300)errors.push("Print v1 supports 24–300 interior pages.");const inside=n<=150?27:36;if(layout.margin+layout.gutter<inside||layout.margin<18)errors.push("Print margins too small for page count.");}
 }catch(e){errors.push(e instanceof Error?e.message:"Layout failure");}
 doc.resume();doc.end();return result;
}
export async function renderPlan(plan:DocumentPlan,answerFile=false,font=fontBytes()):Promise<Buffer>{
 if(plan.errors.length)throw Error("Preflight has blockers");
 if(createHash("sha256").update(font).digest("hex")!==plan.fontHash)throw Error("Original print font unavailable; restore it before retry");
 const pages=answerFile?plan.answerPages:plan.pages;if(!pages.length)throw Error("No pages");
 const doc=new PDFDocument({autoFirstPage:false,margin:0,info:{Title:plan.title+(answerFile?" — Answers":""),Author:plan.layout.author||"PuzzleForge Studio"}});
 const chunks:Buffer[]=[];const complete=new Promise<Buffer>((resolve,reject)=>{doc.on("data",c=>chunks.push(c));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject)});
 try{doc.font(font);const l=plan.layout;const text=(t:string,x:number,y:number,size:number)=>{doc.fontSize(size).text(t,x,y,{lineBreak:false});};
 const center=(t:string,x:number,y:number,w:number,size:number)=>{doc.fontSize(size);text(t,x+(w-doc.widthOfString(t))/2,y,size);};
 for(const page of pages){doc.addPage({size:[plan.width,plan.height],margin:0});doc.strokeColor("black").fillColor("black").lineWidth(l.line);
 for(const line of page.lines||[])text(line.text,page.marginLeft,line.y,line.size);
 for(const b of page.blocks){text(b.label,b.box.x,b.box.y,l.titleSize);doc.fontSize(l.titleSize);let y=b.box.y+doc.currentLineHeight(true)+2;doc.fontSize(l.body);const step=doc.currentLineHeight(true)+2;for(const line of b.lines){text(line,b.box.x,y,l.body);y+=step;}
 if(b.maze){const p=b.maze.data,cell=b.cell,gx=b.gridX,gy=b.gridY;const point=(r:number,c:number)=>[gx+(c+.5)*cell,gy+(r+.5)*cell] as const;
 const vertical=p.settings.orientation==="vertical";
 const endpoint=(which:"start"|"finish")=>{const [r,c]=p[which];const [px]=point(r,c);const label=which==="start"?"Start":"Finish";doc.fontSize(l.body);const xx=Math.max(b.box.x,Math.min(px-doc.widthOfString(label)/2,b.box.x+b.box.w-doc.widthOfString(label)));const yy=which==="start"?gy-doc.currentLineHeight()-3:gy+p.settings.rows*cell+3;text(label,xx,yy,l.body);};
 if(vertical){endpoint("start");endpoint("finish");}else{doc.fontSize(l.body);text("Start (left)",b.box.x,gy-doc.currentLineHeight()-3,l.body);text("Finish (right)",b.box.x,gy+p.settings.rows*cell+3,l.body);}
 if(b.maze.answer){const route=b.maze.answer.path;doc.save().strokeColor("#555555").lineWidth(Math.max(.5,cell*.18)).lineCap("round").dash(Math.max(1,cell*.25),{space:Math.max(1,cell*.14)});doc.moveTo(...point(...route[0]));for(const at of route.slice(1))doc.lineTo(...point(...at));doc.stroke().undash().restore();}
 doc.strokeColor("black").lineWidth(l.line);for(const [x1,y1,x2,y2] of mazeSegments(p))doc.moveTo(gx+x1*cell,gy+y1*cell).lineTo(gx+x2*cell,gy+y2*cell).stroke();
 if(p.settings.markers){for(const at of [p.start,p.finish])doc.circle(...point(...at),Math.min(2,cell*.12)).fill("black");}continue;
 }
 if(b.answer)for(const p of b.paths){doc.save().strokeColor("#aaaaaa").lineWidth(b.cell*.7).lineCap("round").moveTo(b.gridX+(p.startCol+.5)*b.cell,b.gridY+(p.startRow+.5)*b.cell).lineTo(b.gridX+(p.endCol+.5)*b.cell,b.gridY+(p.endRow+.5)*b.cell).stroke().restore();}
 for(let r=0;r<b.grid.length;r++)for(let c=0;c<b.grid[r].length;c++){const x=b.gridX+c*b.cell,y=b.gridY+r*b.cell;doc.rect(x,y,b.cell,b.cell).stroke();doc.fontSize(l.cellText);center(b.grid[r][c],x,y+(b.cell-doc.currentLineHeight())/2,b.cell,l.cellText);}
 }
 if(l.numbering&&page.kind!=="title")center(String(page.number),0,plan.height-l.margin-14,plan.width,10);
 }doc.end();}catch(e){(doc as unknown as import("node:stream").Readable).destroy();throw e;}
 const buffer=await complete;const actual=(buffer.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length;const boxes=[...buffer.toString("latin1").matchAll(/\/MediaBox\s*\[0\s+0\s+([\d.]+)\s+([\d.]+)\]/g)];if(buffer.subarray(0,5).toString()!=="%PDF-"||!buffer.subarray(-1024).includes(Buffer.from("%%EOF"))||actual!==pages.length||boxes.length!==pages.length||boxes.some(b=>Math.abs(Number(b[1])-plan.width)>.01||Math.abs(Number(b[2])-plan.height)>.01)||!buffer.includes(Buffer.from("/FontFile2")))throw Error("Rendered page count or font embedding failed");return buffer;
}
