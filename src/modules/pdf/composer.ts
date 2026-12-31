import {mixedLabels,mixedTypes,mixedIntegrity,type MixedType,type FrozenMix} from "@/lib/mixed-book";
import PDFDocument from "pdfkit";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {sizes,planSchema,defaultPresentation,type LayoutPlan,type DocumentPlan,type Page,type RenderBlock} from "@/lib/composer-contract";
import {validatePuzzleContent,puzzleContentIdentity} from "@/lib/book-integrity";
import {oddRuleLabel,oddShapePoints,oddDotCenters,type OddPayload,type OddAnswer} from "@/lib/engines/odd-one-out";
import type {MirrorPayload,MirrorAnswer} from "@/lib/engines/mirror-drawing";
import type {NonogramPayload,NonogramAnswer} from "@/lib/engines/nonogram";
import type {KakuroPayload,KakuroAnswer} from "@/lib/engines/kakuro";
import type {SudokuPayload,SudokuAnswer} from "@/lib/engines/sudoku";
import type {CrosswordPayload,CrosswordAnswer} from "@/lib/engines/crossword";
import type {SecretCodePayload,SecretCodeAnswer} from "@/lib/engines/secret-code";
import type {ScramblePayload,ScrambleAnswer} from "@/lib/engines/word-scramble";
import type {MazePayload,MazeAnswer} from "@/lib/engines/maze";
export type SourceSlot={id:string;puzzleId:string;versionId:string;versionPuzzleId:string;number:number;data:unknown;answer:unknown;valid:boolean;type:string;difficulty?:string;qualityScore?:number};
export type SourceBook={title:string;theme?:string;revision:string;count:number;status:string;rights:boolean;mix?:FrozenMix;slots:SourceSlot[]};
export const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
export function fontBytes(explicit?:string){
 const configured=explicit??process.env.PUZZLE_PRINT_FONT;const choices=[configured,process.platform==="win32"?path.join(process.env.WINDIR||"C:\\Windows","Fonts","arial.ttf"):undefined,"/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].filter((p):p is string=>!!p);
 for(const f of choices){try{
  const bytes=fs.readFileSync(f);
  if(bytes.length>10000000||bytes.length<12||bytes.readUInt32BE(0)!==0x00010000)throw Error("Invalid TTF");
  let permitted=false;
  for(let i=0;i<bytes.readUInt16BE(4);i++){const o=12+i*16;if(o+16>bytes.length)break;if(bytes.toString("ascii",o,o+4)==="OS/2"){const start=bytes.readUInt32BE(o+8),length=bytes.readUInt32BE(o+12);if(start+length>bytes.length||length<10)break;const flags=bytes.readUInt16BE(start+8);permitted=!(flags&(0x0002|0x0100|0x0200));break;}}
  if(!permitted)throw Error("Font does not permit this embedding mode");
  return bytes;
 }catch{if(configured)throw Error("Configured font is not an eligible embeddable TTF");}}
 throw Error("No approved local print font found. Configure PUZZLE_PRINT_FONT with a licensed embeddable TTF.");
}
type Grid={grid:string[][];words:string[];engine?:string;displayWords?:{display:string}[];settings?:{caseStyle?:string}};
type Paths={words:RenderBlock["paths"]};
export function compose(book:SourceBook,input:LayoutPlan,font=fontBytes()):DocumentPlan{
 const layout=planSchema.parse(input),[width,height]=sizes[layout.size],errors:string[]=[],warnings:string[]=[];
 const presentation=layout.presentation??defaultPresentation;
 const result:DocumentPlan={width,height,layout,title:book.title,revision:book.revision,pages:[],answerPages:[],errors,warnings,fontHash:createHash("sha256").update(font).digest("hex"),sourceDigest:digest(book),answerRefs:book.slots.map(s=>({number:s.number,versionId:s.versionId,digest:digest(s.answer)})),profileVersion:1};
 if(!["ready","exported"].includes(book.status)||book.slots.length!==book.count||!book.count)errors.push("Project must be complete and ready.");
 if(book.mix&&mixedIntegrity(book.mix,book.slots.map(s=>s.data)))errors.push("Mixed book has invalid or duplicate planned slots.");
 if(!book.rights)errors.push("Resource rights review required.");
 if(layout.answers==="none")warnings.push("No answer pages will be included; canonical answers are still checked.");
 if(layout.purpose==="print"&&layout.answers==="separate")warnings.push("Separate answer file is not part of the printed interior.");
 if(layout.purpose==="print"&&(layout.size==="A4"||layout.size==="Letter"))warnings.push("Verify your publisher accepts this trim size.");
 const low=book.slots.filter(s=>s.qualityScore!==undefined&&s.qualityScore<50).map(s=>s.number);if(low.length)warnings.push("Review low quality scores for puzzles "+low.join(", ")+".");
 const seen=new Set<string>();
 for(let i=0;i<book.slots.length;i++){const s=book.slots[i];const k=puzzleContentIdentity(s.data);if(s.number!==i+1||s.puzzleId!==s.versionPuzzleId||(s.type!=="oddoneout"&&s.type!=="mirrordrawing"&&s.type!=="nonogram"&&s.type!=="kakuro"&&s.type!=="sudoku"&&s.type!=="wordsearch"&&s.type!=="maze"&&s.type!=="wordscramble"&&s.type!=="crossword"&&s.type!=="secretcode")||!s.valid||validatePuzzleContent(s.data,s.answer).length)errors.push("Puzzle "+(i+1)+": invalid content, numbering or answer.");if(seen.has(k))errors.push("Puzzle "+(i+1)+": duplicate grid.");seen.add(k);}
 if(errors.length)return result;
 const doc=new PDFDocument({autoFirstPage:false});doc.font(font);
 // Use actual embedded font metrics for every line and cell.
 const lineH=(size:number)=>{doc.fontSize(size);return doc.currentLineHeight(true)+2;};
 const measure=(text:string,size:number)=>{doc.fontSize(size);return doc.widthOfString(text);};
 const wrap=(text:string,size:number,w:number)=>{const out:string[]=[];for(const paragraph of text.split(/\r?\n/)){let line="";for(const word of paragraph.split(/\s+/).filter(Boolean)){if(measure(word,size)>w)throw Error("Text too wide for page");const next=line?line+" "+word:word;if(measure(next,size)>w){out.push(line);line=word;}else line=next;}out.push(line);}return out;};
 const left=(page:number)=>layout.margin+(layout.purpose==="print"&&page%2===1?layout.gutter:0);
 const w=width-2*layout.margin-(layout.purpose==="print"?layout.gutter:0),h=height-2*layout.margin-(layout.numbering?22:0);
 const newPage=(pages:Page[],kind:Page["kind"])=>{const p:Page={kind,number:pages.length+1,marginLeft:left(pages.length+1),blocks:[]};pages.push(p);return p;};
 const renderGroup=(pages:Page[],slots:SourceSlot[],answer:boolean,fullPage=false)=>{
 const page=newPage(pages,answer?"answers":"puzzles"),density=fullPage?1:layout.density,cols=density===4?2:1,rows=density===1?1:2,gap=12,bw=(w-(cols-1)*gap)/cols,bh=(h-(rows-1)*gap)/rows;
 for(let i=0;i<slots.length;i++){const s=slots[i],d=s.data as Grid,a=s.answer as Paths,x=page.marginLeft+(i%cols)*(bw+gap),y=layout.margin+Math.floor(i/cols)*(bh+gap);
 const engineSlug=(d as {engine?:string}).engine;
 const label=(answer?"Solution ":"Puzzle ")+s.number+(book.mix&&engineSlug&&mixedTypes.includes(engineSlug as MixedType)?" - "+mixedLabels[engineSlug as MixedType]:"");
 const odd=(d as unknown as OddPayload).engine==="odd-one-out"?d as unknown as OddPayload:null;
 const mirror=(d as unknown as MirrorPayload).engine==="mirror-drawing"?d as unknown as MirrorPayload:null;
 const nonogram=(d as unknown as NonogramPayload).engine==="nonogram"?d as unknown as NonogramPayload:null;
 const left=nonogram?Math.max(...nonogram.rowClues.map(v=>v.length)):0,above=nonogram?Math.max(...nonogram.columnClues.map(v=>v.length)):0;
 const kakuro=(d as unknown as KakuroPayload).engine==="kakuro"?d as unknown as KakuroPayload:null;
 const sudoku=(d as unknown as SudokuPayload).engine==="sudoku"?d as unknown as SudokuPayload:null;
 const crossword=(d as unknown as CrosswordPayload).engine==="crossword"?d as unknown as CrosswordPayload:null;
 const secretCode=(d as unknown as SecretCodePayload).engine==="secret-code"?d as unknown as SecretCodePayload:null;
 const scramble=(d as unknown as ScramblePayload).engine==="word-scramble"?d as unknown as ScramblePayload:null;
 const isMaze=(d as unknown as MazePayload).engine==="maze";
 const maze=isMaze?d as unknown as MazePayload:null;
 const grid=(scramble||secretCode)?[[""]]:odd?Array.from({length:odd.settings.rows},()=>Array<string>(odd.settings.choices+2).fill("")):mirror?Array.from({length:mirror.settings.size},()=>Array<string>(mirror.settings.size).fill("")):nonogram?Array.from({length:nonogram.settings.size+above},()=>Array<string>(nonogram.settings.size+left).fill("")):kakuro?kakuro.grid.map(row=>row.map(cell=>cell.kind==="white"&&cell.given?String(cell.given):"")):sudoku?sudoku.grid.map(row=>row.map(v=>v?String(v):"")):crossword?crossword.grid.map(row=>row.map(ch=>ch??"")):maze?Array.from({length:maze.settings.rows},()=>Array<string>(maze.settings.columns).fill("")):d.settings?.caseStyle==="lower"?d.grid.map(r=>r.map(c=>c.toLowerCase())):d.grid;
 const words=scramble||maze||crossword||secretCode||sudoku||kakuro||nonogram||mirror||odd?[]:d.displayWords?.map(e=>e.display)||d.words;
 try{
 const wordSearch=!odd&&!mirror&&!nonogram&&!kakuro&&!sudoku&&!crossword&&!secretCode&&!scramble&&!maze&&Array.isArray(d.grid)&&Array.isArray(d.words);
 let wordDesign:RenderBlock["wordDesign"];
 let wordHeight=0;
 if(wordSearch){
  const heading=answer?"Answer key":"Words to find",headingSize=Math.max(10,layout.body),step=lineH(layout.body),headStep=lineH(headingSize);
  const list=answer?(presentation.showCoordinates?(a.words??[]).map(p=>p.word+": ("+p.startRow+", "+p.startCol+") – ("+p.endRow+", "+p.endCol+")"):[]):words;
  const available=bw-12, gapCol=12;
  let columns=1;
  for(let n=Math.min(4,Math.max(1,list.length));n>=1;n--){const cw=(available-(n-1)*gapCol)/n;if(list.every(v=>measure(v,layout.body)<=cw)){columns=n;break;}}
  const cw=(available-(columns-1)*gapCol)/columns,rows=Math.ceil(list.length/columns);
  if(list.some(v=>measure(v,layout.body)>cw))throw Error("Word or coordinate exceeds available width");
  const meta=!answer&&presentation.showDifficulty&&s.difficulty?"Difficulty: "+s.difficulty: "";
  const quality=!answer&&presentation.showQuality&&s.qualityScore!==undefined?"Quality: "+s.qualityScore+"/100":"";
  const note=[meta,quality].filter(Boolean).join("  ·  ");
  const noteHeight=note?lineH(Math.min(layout.body,11)):0;
  const instruction=answer?"Highlighted paths show the answers.":"Find the listed words in the grid.";
  const instructionY=y+lineH(layout.titleSize),headingY=instructionY+step+3;
  wordDesign={style:presentation.style,heading,headingY,headingSize,instruction,instructionY,items:[]};
  for(let j=0;j<list.length;j++)wordDesign.items.push({text:list[j],x:x+4+Math.floor(j/rows)*(cw+gapCol),y:headingY+headStep+(j%rows)*step});
  wordHeight=step+3+headStep+rows*step+noteHeight+4;
  if(note){wordDesign.note=note;wordDesign.noteY=headingY+headStep+rows*step;}
 }
 const lines=wordSearch?[]:odd?wrap("Find the one symbol that differs in the stated attribute.",layout.body,bw-8):mirror?wrap(answer?"Solid: original; dashed: reflected answer.":"Reflect each line across the dashed symmetry axis.",layout.body,bw-8):answer||scramble||crossword||secretCode||sudoku||kakuro||nonogram||mirror||odd?[]:wrap(words.join(" · "),layout.body,bw-8);
 if(measure(label,layout.titleSize)>bw-8)throw Error("Puzzle heading does not fit");
 const titleH=lineH(layout.titleSize),wordsH=lines.length*lineH(layout.body),top=titleH+wordsH+12+wordHeight;
 const crosswordClues=crossword?[...crossword.entries.filter(e=>e.direction==="across").map(e=>"Across "+e.number+": "+e.clue),...crossword.entries.filter(e=>e.direction==="down").map(e=>"Down "+e.number+": "+e.clue)].flatMap(v=>wrap(v,Math.min(10,layout.body),bw-8)):[];
 const clueStep=lineH(Math.min(10,layout.body));
 const clueHeight=crossword?crosswordClues.length*clueStep+8:0;
 const cell=scramble||secretCode?1:Math.floor(Math.min((bw-4)/grid[0].length,(bh-top-clueHeight-5)/grid.length,odd?48:mirror?34:nonogram?30:crossword?26:kakuro?42:sudoku?48:36)*100)/100;
 const minimum=scramble||secretCode?0:odd?Math.max(25,layout.cellText*(layout.largePrint?2.3:1.7)):mirror?(layout.largePrint?16:10):nonogram?Math.max(12,layout.cellText*(layout.largePrint?1.5:1.2)):kakuro?Math.max(17,layout.cellText*1.6):sudoku?Math.max(12,layout.cellText*1.5):crossword?Math.max(7,layout.cellText*1.2):maze?4:Math.max(layout.cellText*1.42,measure("W",layout.cellText)+4,lineH(layout.cellText)+2);
 if(cell<minimum)throw Error("Grid or word bank cannot fit at minimum readable size");
 const codeHints=secretCode?secretCode.hints.map(x=>x.code+"="+x.letter).join("  "):"";
 const codeRows=secretCode?secretCode.items.map((item,i)=>({number:item.number,encoded:item.codes.map(v=>String(v).padStart(2,"0")).join(" "),solution:(a as unknown as SecretCodeAnswer).words[i]?.word??""})):[];
 const codeRowHeight=secretCode?Math.min(34,(bh-top-lineH(layout.body)-8)/secretCode.items.length):0;
 if(secretCode){if(codeRowHeight<Math.max(16,layout.body*1.5))throw Error("Secret Code rows cannot fit");if(measure(codeHints,Math.min(10,layout.body))>bw-8)throw Error("Secret Code hint key too wide");for(const row of codeRows)if(measure(row.encoded,Math.min(layout.body,11))>bw-8)throw Error("Code row too wide for page");}
 const rowHeight=scramble?Math.min(30,(bh-top-10)/scramble.items.length):0;
 if(scramble){if(rowHeight<Math.max(16,layout.body*1.35))throw Error("Word Scramble rows cannot fit at readable size");for(let i=0;i<scramble.items.length;i++){const item=scramble.items[i],solution=(a as unknown as ScrambleAnswer).words[i]?.word??"";const display=(answer?solution:item.scrambled)+(item.hint&&!answer?"  ("+item.hint+")":"");if(measure(String(item.number)+". "+display,layout.body)>bw-12)throw Error("Word Scramble answer too wide for page");}}
 page.blocks.push({...(wordDesign?{wordDesign}:{}),...(odd?{odd:{rows:odd.rows,indices:answer?(a as unknown as OddAnswer).indices:undefined}}:{}),...(mirror?{mirror:{size:mirror.settings.size,axis:mirror.settings.axis,description:mirror.description,segments:mirror.segments,reflected:answer?(a as unknown as MirrorAnswer).segments:undefined}}:{}),...(nonogram?{nonogram:{rowClues:nonogram.rowClues,columnClues:nonogram.columnClues,solved:answer?(a as unknown as NonogramAnswer).grid:undefined,left,above,size:nonogram.settings.size}}:{}),...(kakuro?{kakuro:{cells:kakuro.grid,solved:(a as unknown as KakuroAnswer).grid,size:kakuro.settings.size}}:{}),...(sudoku?{sudoku:{size:sudoku.settings.size,boxRows:sudoku.settings.size===6?2:sudoku.settings.size===4?2:3,boxCols:sudoku.settings.size===6?3:sudoku.settings.size===4?2:3,givens:sudoku.grid,solved:(a as unknown as SudokuAnswer).grid}}:{}),...(crossword?{crossword:{filled:crossword.grid.map(row=>row.map(ch=>ch!==null)),numbers:crossword.grid.map((row,r)=>row.map((ch,c)=>ch===null?null:crossword.entries.find(e=>e.row===r&&e.col===c)?.number??null)),clues:crosswordClues,clueY:y+top+crossword.settings.size*cell+8,clueStep}}:{}),...(secretCode?{secretCode:{rows:codeRows,hints:codeHints,rowHeight:codeRowHeight}}:{}),...(scramble?{scramble:{rows:scramble.items.map((item,i)=>({...item,scrambled:scramble.settings.caseStyle==="lower"?item.scrambled.toLowerCase():item.scrambled,hint:scramble.settings.caseStyle==="lower"?item.hint.toLowerCase():item.hint,solution:scramble.settings.caseStyle==="lower"?(a as unknown as ScrambleAnswer).words[i].word.toLowerCase():(a as unknown as ScrambleAnswer).words[i].word})),rowHeight}}:{}),...(maze?{maze:{cells:maze.cells,path:(a as unknown as MazeAnswer).path}}:{}),number:s.number,label,grid,words,paths:answer&&!maze&&!scramble&&!crossword&&!secretCode&&!sudoku&&!kakuro&&!nonogram&&!mirror&&!odd?a.words:[],box:{x,y,w:bw,h:bh},gridX:x+(bw-grid[0].length*cell)/2,gridY:y+top,cell,lines,answer,versionId:s.versionId});
 }catch(e){errors.push("Page "+page.number+", puzzle "+s.number+": "+(e instanceof Error?e.message:"Layout does not fit")+". Choose fewer puzzles per page or a larger size.");}
 }};
 try{
 if(w<100||h<100)throw Error("Margins leave insufficient content space");
 if(layout.front){
  const page=newPage(result.pages,"title");
  const title=presentation.coverTitle||book.title,theme=presentation.theme||book.theme||"";
  page.coverDesign={style:presentation.style,title,subtitle:presentation.subtitle,theme,author:layout.author,count:book.count};
  // Measure every cover field before rendering; long titles must never clip.
  const titleLines=wrap(title,layout.titleSize+6,w-24);
  const subLines=wrap(presentation.subtitle,layout.body,w-24),themeLines=wrap(theme,layout.body,w-24),authorLines=wrap(layout.author,layout.body,w-24);
  const total=titleLines.length*lineH(layout.titleSize+6)+(subLines.length+themeLines.length+authorLines.length+1)*lineH(layout.body)+72;
  if(total>h-20)errors.push("Cover text does not fit. Shorten the cover fields.");
  page.lines=[];let y=layout.margin+Math.max(20,(h-total)/2);
  for(const text of titleLines){page.lines.push({text,size:layout.titleSize+6,y});y+=lineH(layout.titleSize+6);}
  y+=14;
  for(const text of [...subLines,...themeLines,book.count+" Puzzles",...authorLines].filter(Boolean)){page.lines.push({text,size:layout.body,y});y+=lineH(layout.body);}
  if(layout.instructions){y+=14;for(const text of wrap(layout.instructions,layout.body,w-24)){page.lines.push({text,size:layout.body,y});y+=lineH(layout.body);}}
  if(y>height-layout.margin-22)errors.push("Front matter does not fit.");
 }
 for(let i=0;i<book.slots.length;i+=layout.density){const group=book.slots.slice(i,i+layout.density);renderGroup(result.pages,group,false);if(layout.answers==="after")renderGroup(result.pages,group,true);}
 if(layout.answers==="back"||layout.answers==="separate"){
  // Word-search answer grids get their own page, even in compact books.
  const target=layout.answers==="back"?result.pages:result.answerPages;
  for(let i=0;i<book.slots.length;){
   const s=book.slots[i],word=s.type==="wordsearch";
   if(word){renderGroup(target,[s],true,true);i++;continue;}
   let end=i+1;while(end<book.slots.length&&end-i<layout.density&&book.slots[end].type!=="wordsearch")end++;
   renderGroup(target,book.slots.slice(i,end),true);i=end;
  }
 }
 if(layout.purpose==="print"){if(layout.line<.75)errors.push("Print grid lines must be at least 0.75 pt.");const n=result.pages.length;if(n<24||n>300)errors.push("Print v1 supports 24–300 interior pages.");const inside=n<=150?27:36;if(layout.margin+layout.gutter<inside||layout.margin<18)errors.push("Print margins too small for page count.");}
 }catch(e){errors.push(e instanceof Error?e.message:"Layout failure");}
 doc.resume();doc.end();return result;
}
export function drawPuzzleBlock(doc:PDFKit.PDFDocument,b:RenderBlock,l:LayoutPlan){
 const text=(t:string,x:number,y:number,size:number)=>{doc.fontSize(size).text(t,x,y,{lineBreak:false});};
 const center=(t:string,x:number,y:number,w:number,size:number)=>{doc.fontSize(size);text(t,x+(w-doc.widthOfString(t))/2,y,size);};
 if(b.wordDesign){
  const d=b.wordDesign;
  doc.save();doc.fillColor(d.style==="color"?"#164e63":"#111111");
  text(b.label,b.box.x,b.box.y,l.titleSize);
  text(d.instruction,b.box.x+4,d.instructionY,l.body);
  text(d.heading,b.box.x+4,d.headingY,d.headingSize);
  for(const item of d.items)text(item.text,item.x,item.y,l.body);
  if(d.note&&d.noteY!==undefined)text(d.note,b.box.x+4,d.noteY,Math.min(l.body,11));
  doc.restore();
  if(b.answer)for(const p of b.paths){
   doc.save().strokeOpacity(.45).strokeColor(d.style==="color"?"#22a7b6":"#999999").lineWidth(b.cell*.7).lineCap("round")
    .moveTo(b.gridX+(p.startCol+.5)*b.cell,b.gridY+(p.startRow+.5)*b.cell)
    .lineTo(b.gridX+(p.endCol+.5)*b.cell,b.gridY+(p.endRow+.5)*b.cell).stroke().restore();
  }
  doc.save().strokeColor(d.style==="color"?"#7ca8b3":"#aaaaaa").lineWidth(Math.min(l.line,.55));
  const x=b.gridX,y=b.gridY,c=b.cell;
  for(let i=0;i<=b.grid.length;i++)doc.moveTo(x,y+i*c).lineTo(x+b.grid[0].length*c,y+i*c).stroke();
  for(let i=0;i<=b.grid[0].length;i++)doc.moveTo(x+i*c,y).lineTo(x+i*c,y+b.grid.length*c).stroke();
  doc.restore().fillColor("black");
  for(let r=0;r<b.grid.length;r++)for(let col=0;col<b.grid[r].length;col++){doc.fontSize(l.cellText);center(b.grid[r][col],x+col*c,y+r*c+(c-doc.currentLineHeight())/2,c,l.cellText);}
  return;
 }
 text(b.label,b.box.x,b.box.y,l.titleSize);doc.fontSize(l.titleSize);let y=b.box.y+doc.currentLineHeight(true)+2;doc.fontSize(l.body);const step=doc.currentLineHeight(true)+2;for(const line of b.lines){text(line,b.box.x,y,l.body);y+=step;}
 if(b.odd){
  const q=b.odd,cell=b.cell,xx=b.gridX,yy=b.gridY;
  for(let r=0;r<q.rows.length;r++){
   const row=q.rows[r],y=yy+r*cell;
   const label=(r+1)+". "+oddRuleLabel(row.rule);doc.fontSize(Math.min(l.body,cell*.33)).fillColor("black").text(label,xx+2,y+cell*.36,{lineBreak:false});
   for(let j=0;j<row.choices.length;j++){
    const sym=row.choices[j],x=xx+(j+2)*cell,size=cell*.83,sx=x+(cell-size)/2,sy=y+(cell-size)/2,solid=sym.fill==="solid";
    doc.save().strokeColor("black").lineWidth(Math.max(.7,size*.045)).fillColor(solid?"black":"white");
    if(sym.shape==="circle")doc.circle(sx+size*.5,sy+size*.5,size*.36);
    else{const points=oddShapePoints(sym.shape);doc.moveTo(sx+points[0][0]*size,sy+points[0][1]*size);for(const p of points.slice(1))doc.lineTo(sx+p[0]*size,sy+p[1]*size);doc.closePath();}
    doc.fillAndStroke();doc.fillColor(solid?"white":"black");for(const [dx,dy] of oddDotCenters(sym))doc.circle(sx+dx*size,sy+dy*size,size*.039).fill();doc.restore();
    if(b.answer&&q.indices?.[r]===j)doc.save().lineWidth(1.4).strokeColor("black").roundedRect(x+1,y+1,cell-2,cell-2,3).stroke().restore();
   }
  }return;
 }
 if(b.mirror){
  const q=b.mirror,n=q.size,h=n/2,cell=b.cell,xx=b.gridX,yy=b.gridY,vertical=q.axis==="vertical";
  doc.save().strokeColor("#a6a6a6").lineWidth(.45);for(let i=0;i<=n;i++){doc.moveTo(xx+i*cell,yy).lineTo(xx+i*cell,yy+n*cell).stroke();doc.moveTo(xx,yy+i*cell).lineTo(xx+n*cell,yy+i*cell).stroke();}doc.restore();
  doc.save().strokeColor("#333333").lineWidth(1.2).dash(3,{space:2}).moveTo(xx+(vertical?h:0)*cell,yy+(vertical?0:h)*cell).lineTo(xx+(vertical?h:n)*cell,yy+(vertical?n:h)*cell).stroke().undash().restore();
  doc.save().strokeColor("black").lineWidth(2);for(const s of q.segments)doc.moveTo(xx+s[0][0]*cell,yy+s[0][1]*cell).lineTo(xx+s[1][0]*cell,yy+s[1][1]*cell).stroke();doc.restore();
  if(b.answer&&q.reflected){doc.save().strokeColor("#444444").lineWidth(1.8).dash(5,{space:2});for(const s of q.reflected)doc.moveTo(xx+s[0][0]*cell,yy+s[0][1]*cell).lineTo(xx+s[1][0]*cell,yy+s[1][1]*cell).stroke();doc.undash().restore();}return;
 }
 if(b.sudoku){
  const q=b.sudoku,cell=b.cell,xx=b.gridX,yy=b.gridY;
  for(let r=0;r<q.size;r++)for(let col=0;col<q.size;col++){const x=xx+col*cell,y=yy+r*cell,v=b.answer?q.solved[r][col]:q.givens[r][col];doc.rect(x,y,cell,cell).stroke();if(v){doc.fontSize(l.cellText);center(String(v),x,y+(cell-doc.currentLineHeight())/2,cell,l.cellText);}}
  doc.save().lineWidth(Math.max(1.5,l.line*2));for(let r=0;r<=q.size;r+=q.boxRows)doc.moveTo(xx,yy+r*cell).lineTo(xx+q.size*cell,yy+r*cell).stroke();for(let col=0;col<=q.size;col+=q.boxCols)doc.moveTo(xx+col*cell,yy).lineTo(xx+col*cell,yy+q.size*cell).stroke();doc.restore();return;
 }
 if(b.kakuro){
  const q=b.kakuro,cell=b.cell,xx=b.gridX,yy=b.gridY;
  for(let r=0;r<q.cells.length;r++)for(let col=0;col<q.cells[r].length;col++){const v=q.cells[r][col],x=xx+col*cell,y=yy+r*cell;if(v.kind==="block"){
   doc.save().fillColor("#222222").rect(x,y,cell,cell).fill().restore();doc.rect(x,y,cell,cell).stroke();
   if(v.down!==undefined||v.right!==undefined){doc.save().strokeColor("#bbbbbb").lineWidth(.7).moveTo(x,y).lineTo(x+cell,y+cell).stroke();const f=Math.min(9,cell*.24);doc.fillColor("white").fontSize(f);if(v.down!==undefined)text(String(v.down),x+cell-2-doc.widthOfString(String(v.down)),y+1,f);if(v.right!==undefined)text(String(v.right),x+2,y+cell-doc.currentLineHeight()-1,f);doc.restore();}
  }else{doc.rect(x,y,cell,cell).stroke();const n=b.answer?q.solved[r][col]:v.given;if(n){doc.fontSize(l.cellText);center(String(n),x,y+(cell-doc.currentLineHeight())/2,cell,l.cellText);}}}return;
 }
 if(b.nonogram){
  const q=b.nonogram,n=q.size,cell=b.cell,xx=b.gridX,yy=b.gridY;
  const clueSize=Math.min(l.cellText,cell*.68);doc.fontSize(clueSize);
  for(let r=0;r<n;r++)q.rowClues[r].forEach((v,i)=>center(String(v),xx+(q.left-q.rowClues[r].length+i)*cell,yy+(q.above+r)*cell+(cell-doc.currentLineHeight())/2,cell,clueSize));
  for(let c=0;c<n;c++)q.columnClues[c].forEach((v,i)=>center(String(v),xx+(q.left+c)*cell,yy+(q.above-q.columnClues[c].length+i)*cell+(cell-doc.currentLineHeight())/2,cell,clueSize));
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){const x=xx+(q.left+c)*cell,y=yy+(q.above+r)*cell;if(b.answer&&q.solved?.[r]?.[c]===1)doc.save().fillColor("black").rect(x,y,cell,cell).fill().restore();doc.rect(x,y,cell,cell).stroke();}
  doc.save().lineWidth(Math.max(1.4,l.line*2));for(let i=0;i<=n;i+=5){const x=xx+(q.left+i)*cell,y=yy+(q.above+i)*cell;doc.moveTo(x,yy+q.above*cell).lineTo(x,yy+(q.above+n)*cell).stroke();doc.moveTo(xx+q.left*cell,y).lineTo(xx+(q.left+n)*cell,y).stroke();}doc.restore();return;
 }
 if(b.secretCode){
  const sc=b.secretCode;doc.fontSize(Math.min(10,l.body));text("Decoder: "+sc.hints,b.box.x+2,b.gridY,Math.min(10,l.body));
  for(let i=0;i<sc.rows.length;i++){const row=sc.rows[i],y=b.gridY+doc.currentLineHeight(true)+6+i*sc.rowHeight;doc.fontSize(Math.min(11,l.body));text(row.number+".  "+row.encoded,b.box.x+2,y,Math.min(11,l.body));if(b.answer){text(row.solution,b.box.x+2,y+sc.rowHeight*.45,Math.min(10,l.body));}else{doc.save().strokeColor("#888").lineWidth(.6).moveTo(b.box.x+b.box.w*.55,y+sc.rowHeight-4).lineTo(b.box.x+b.box.w-6,y+sc.rowHeight-4).stroke().restore();}}
  return;
 }
 if(b.crossword){
  const cr=b.crossword;for(let r=0;r<b.grid.length;r++)for(let c=0;c<b.grid[r].length;c++){const x=b.gridX+c*b.cell,y=b.gridY+r*b.cell;const filled=cr.filled[r][c];doc.save().fillColor(filled?"#ffffff":"#1f2937").rect(x,y,b.cell,b.cell).fill().restore();doc.rect(x,y,b.cell,b.cell).stroke();if(filled){const n=cr.numbers[r][c];if(n!==null){doc.fontSize(Math.min(7,b.cell*.32));text(String(n),x+1,y+1,Math.min(7,b.cell*.32));}if(b.answer){doc.fontSize(l.cellText);center(b.grid[r][c],x,y+(b.cell-doc.currentLineHeight())/2,b.cell,l.cellText);}}}
  for(let i=0;i<cr.clues.length;i++)text(cr.clues[i],b.box.x+2,cr.clueY+i*cr.clueStep,Math.min(10,l.body));
  return;
 }
 if(b.scramble){
  doc.fontSize(l.body);for(let i=0;i<b.scramble.rows.length;i++){const r=b.scramble.rows[i],y=b.gridY+i*b.scramble.rowHeight;const value=b.answer?r.solution:r.scrambled;text(r.number+".  "+(b.answer?value:value+(r.hint?"  ("+r.hint+")":"")),b.box.x+3,y,l.body);if(!b.answer){const lineY=y+b.scramble.rowHeight-5;doc.save().strokeColor("#777777").lineWidth(.6).moveTo(b.box.x+b.box.w*.54,lineY).lineTo(b.box.x+b.box.w-10,lineY).stroke().restore();}}
  return;
 }
 if(b.maze){
  const maze=b.maze;
  if(b.answer&&maze.path.length){doc.save().strokeColor("#999999").lineWidth(Math.max(1.5,b.cell*.28)).lineCap("round");for(let i=0;i<maze.path.length;i++){const p=maze.path[i],x=b.gridX+(p.col+.5)*b.cell,y=b.gridY+(p.row+.5)*b.cell;if(i===0)doc.moveTo(x,y);else doc.lineTo(x,y);}doc.stroke().restore();}
  doc.save().strokeColor("black").lineWidth(Math.max(l.line,.75));for(let r=0;r<maze.cells.length;r++)for(let c=0;c<maze.cells[r].length;c++){const cell=maze.cells[r][c],x=b.gridX+c*b.cell,y=b.gridY+r*b.cell;if(cell.north)doc.moveTo(x,y).lineTo(x+b.cell,y).stroke();if(cell.west)doc.moveTo(x,y).lineTo(x,y+b.cell).stroke();if(r===maze.cells.length-1&&cell.south)doc.moveTo(x,y+b.cell).lineTo(x+b.cell,y+b.cell).stroke();if(c===maze.cells[r].length-1&&cell.east)doc.moveTo(x+b.cell,y).lineTo(x+b.cell,y+b.cell).stroke();}doc.restore();return;
 }
 if(b.answer)for(const p of b.paths){doc.save().strokeColor("#aaaaaa").lineWidth(b.cell*.7).lineCap("round").moveTo(b.gridX+(p.startCol+.5)*b.cell,b.gridY+(p.startRow+.5)*b.cell).lineTo(b.gridX+(p.endCol+.5)*b.cell,b.gridY+(p.endRow+.5)*b.cell).stroke().restore();}
 for(let r=0;r<b.grid.length;r++)for(let c=0;c<b.grid[r].length;c++){const x=b.gridX+c*b.cell,y=b.gridY+r*b.cell;doc.rect(x,y,b.cell,b.cell).stroke();doc.fontSize(l.cellText);center(b.grid[r][c],x,y+(b.cell-doc.currentLineHeight())/2,b.cell,l.cellText);}
 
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
 if(page.coverDesign){
  const c=page.coverDesign;
  if(c.style==="color"){doc.save().fillColor("#e6f4f5").rect(0,0,plan.width,14).fill();doc.fillColor("#146478").rect(0,14,plan.width,4).fill().restore();}
  else {doc.save().strokeColor("#999999").lineWidth(.7).moveTo(page.marginLeft,l.margin+8).lineTo(plan.width-page.marginLeft,l.margin+8).stroke().restore();}
  doc.fillColor(c.style==="color"?"#164e63":"#111111");
  for(const line of page.lines||[])center(line.text,page.marginLeft,line.y,plan.width-2*page.marginLeft,line.size);
  doc.fillColor("black");
 }else for(const line of page.lines||[])text(line.text,page.marginLeft,line.y,line.size);
 for(const b of page.blocks)drawPuzzleBlock(doc,b,l);
 if(l.numbering&&page.kind!=="title")center(String(page.number),0,plan.height-l.margin-14,plan.width,10);
 }doc.end();}catch(e){(doc as unknown as import("node:stream").Readable).destroy();throw e;}
 const buffer=await complete;const actual=(buffer.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length;const boxes=[...buffer.toString("latin1").matchAll(/\/MediaBox\s*\[0\s+0\s+([\d.]+)\s+([\d.]+)\]/g)];if(buffer.subarray(0,5).toString()!=="%PDF-"||!buffer.subarray(-1024).includes(Buffer.from("%%EOF"))||actual!==pages.length||boxes.length!==pages.length||boxes.some(b=>Math.abs(Number(b[1])-plan.width)>.01||Math.abs(Number(b[2])-plan.height)>.01)||!buffer.includes(Buffer.from("/FontFile2")))throw Error("Rendered page count or font embedding failed");return buffer;
}
