/** Rebuild the small, solution-free Lab illustrations from validated engine output. */
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {resolve} from "node:path";
import {engineRegistry} from "../src/lib/engines/registry";
import {labGuidance,type LabSlug} from "../src/lib/lab-guidance";
import type {WordSearchPayload} from "../src/lib/engines/word-search";
import type {MazePayload} from "../src/lib/engines/maze";
import type {ScramblePayload} from "../src/lib/engines/word-scramble";
import type {CrosswordPayload} from "../src/lib/engines/crossword";
import type {SecretCodePayload} from "../src/lib/engines/secret-code";
import type {SudokuPayload} from "../src/lib/engines/sudoku";
import type {KakuroPayload} from "../src/lib/engines/kakuro";
import type {NonogramPayload} from "../src/lib/engines/nonogram";
import type {MirrorPayload} from "../src/lib/engines/mirror-drawing";
import type {OddPayload} from "../src/lib/engines/odd-one-out";
type Payload=WordSearchPayload|MazePayload|ScramblePayload|CrosswordPayload|SecretCodePayload|SudokuPayload|KakuroPayload|NonogramPayload|MirrorPayload|OddPayload;
type SampleEngine={defaults:(s:string)=>unknown;generate:(s:unknown,r:unknown,n:number)=>{data:Payload;answer:unknown};validate:(p:Payload,a:unknown)=>string[]};
const words="APPLE BANANA CHERRY DATE ELDER FIG GRAPE HAZEL KIWI LEMON MANGO NECTAR ORANGE PEACH QUINCE RAISIN STRAWBERRY TOMATO WALNUT BERRY COCONUT MELON PEAR PLUM LIME PEPPER OLIVE APRICOT PAPAYA GUAVA".split(" ").map(normalized=>({normalized,display:normalized}));
const ink="#273665",muted="#64749a",line="#b4c2df",paper="#f5f7ff",white="#ffffff";
const esc=(v:unknown)=>String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const rect=(x:number,y:number,w:number,h:number,fill=white,stroke=line)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width=".65"/>`;
const ln=(x:number,y:number,a:number,b:number,c=ink,sw=1)=>`<path d="M${x} ${y}L${a} ${b}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`;
const txt=(x:number,y:number,v:unknown,size=8,color=ink,anchor="middle")=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}" font-family="monospace">${esc(v)}</text>`;
function cells(rows:number,cols:number,draw:(r:number,c:number,x:number,y:number,s:number)=>string,box=96){
 const s=box/Math.max(rows,cols),x0=(180-cols*s)/2,y0=(120-rows*s)/2;
 return Array.from({length:rows},(_,r)=>Array.from({length:cols},(_,c)=>draw(r,c,x0+c*s,y0+r*s,s)).join("")).join("");
}
function render(p:Payload):string{
 switch(p.engine){
 case "word-search":return cells(p.grid.length,p.grid[0].length,(r,c,x,y,s)=>rect(x,y,s,s)+txt(x+s/2,y+s*.73,p.grid[r][c],s*.66));
 case "maze":return cells(p.cells.length,p.cells[0].length,(r,c,x,y,s)=>{const v=p.cells[r][c];return (v.north?ln(x,y,x+s,y):"")+(v.west?ln(x,y,x,y+s):"")+(v.east?ln(x+s,y,x+s,y+s):"")+(v.south?ln(x,y+s,x+s,y+s):"");});
 case "word-scramble":return p.items.slice(0,4).map((v,i)=>txt(25,24+i*23,v.number+".",9,muted)+txt(42,24+i*23,v.scrambled,11,ink,"start")+ln(112,26+i*23,154,26+i*23,line)).join("");
 case "crossword":{const starts=new Map(p.entries.map(e=>[e.row+":"+e.col,e.number]));return cells(p.grid.length,p.grid[0].length,(r,c,x,y,s)=>p.grid[r][c]===null?"":rect(x,y,s,s,white,ink)+(starts.has(r+":"+c)?txt(x+1,y+s*.48,starts.get(r+":"+c),s*.5,ink,"start"):"")); }
 case "secret-code":return p.items.slice(0,4).map((v,i)=>txt(25,24+i*23,v.number+".",9,muted)+v.codes.map((n,j)=>rect(39+j*17,12+i*23,16,17)+txt(47+j*17,24+i*23,n,8)).join("")).join("");
 case "sudoku":return cells(p.grid.length,p.grid[0].length,(r,c,x,y,s)=>rect(x,y,s,s)+ (p.grid[r][c]?txt(x+s/2,y+s*.72,p.grid[r][c],s*.55):""));
 case "kakuro":return cells(p.grid.length,p.grid[0].length,(r,c,x,y,s)=>{const v=p.grid[r][c];if(v.kind==="white")return rect(x,y,s,s)+(v.given?txt(x+s/2,y+s*.72,v.given,s*.5):"");return rect(x,y,s,s,ink,ink)+(v.right||v.down?ln(x,y,x+s,y+s,line,.7):"")+(v.right?txt(x+s*.26,y+s*.76,v.right,s*.27,white):"")+(v.down?txt(x+s*.75,y+s*.32,v.down,s*.27,white):"");});
 case "nonogram":{const n=p.rowClues.length,s=13,x0=(180-(n+2)*s)/2+s*2,y0=27;return p.columnClues.map((cl,c)=>txt(x0+c*s+s/2,y0-4,cl.join("·"),6)).join("")+p.rowClues.map((cl,r)=>txt(x0-4,y0+r*s+9,cl.join("·"),7,ink,"end")).join("")+Array.from({length:n*n},(_,i)=>rect(x0+i%n*s,y0+Math.floor(i/n)*s,s,s)).join("");}
 case "mirror-drawing":{const s=96/p.settings.size,x=42,y=12;return rect(x,y,96,96,white)+`<path d="M90 12V108" stroke="${muted}" stroke-dasharray="3 3"/>`+p.segments.map(([a,b])=>ln(x+a[0]*s,y+a[1]*s,x+b[0]*s,y+b[1]*s,ink,1.6)).join("");}
 case "odd-one-out":return p.rows.slice(0,3).map((r,i)=>r.choices.map((v,j)=>{const x=40+j*25,y=22+i*35,f=v.fill==="solid"?ink:white;let shape=v.shape==="circle"?`<circle cx="${x}" cy="${y}" r="8" fill="${f}" stroke="${ink}"/>`:v.shape==="square"?rect(x-8,y-8,16,16,f,ink):`<polygon points="${v.shape==="triangle"?`${x},${y-9} ${x-9},${y+8} ${x+9},${y+8}`:`${x},${y-9} ${x-9},${y} ${x},${y+9} ${x+9},${y}`}" fill="${f}" stroke="${ink}"/>`;return shape+Array.from({length:v.dots},(_,k)=>`<circle cx="${x+(k-(v.dots-1)/2)*3}" cy="${y}" r="1.2" fill="${v.fill==="solid"?white:ink}"/>`).join("");}).join("")).join("");
 }
}
const check=process.argv.includes("--check"),dir=resolve("public/lab-samples");
mkdirSync(dir,{recursive:true});
for(const slug of Object.keys(labGuidance) as LabSlug[]){
 const engine=engineRegistry[slug] as unknown as SampleEngine;
 const result=engine.generate(engine.defaults("Easy"),slug==="mirror-drawing"?null:words,12345);
 const errors=engine.validate(result.data,result.answer);
 if(errors.length)throw Error(slug+": "+errors.join("; "));
 const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><rect width="180" height="120" rx="8" fill="${paper}"/>${render(result.data)}</svg>\n`;
 const file=resolve(dir,slug+".svg");
 if(check){if(readFileSync(file,"utf8")!==svg)throw Error("Stale sample: "+slug);}
 else writeFileSync(file,svg);
}
console.log("Validated 10 deterministic, solution-free Lab samples.");
