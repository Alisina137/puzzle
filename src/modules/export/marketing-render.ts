import {inflateSync} from "node:zlib";
import PDFDocument from "pdfkit";
import {fontBytes} from "@/modules/pdf/composer";
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {mkdtemp,writeFile,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
const exec=promisify(execFile);
export const sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
export function pngSize(b:Buffer,maxEdge=2400){if(b.length<33||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||b.toString("ascii",12,16)!=="IHDR")throw Error("Invalid PNG");const width=b.readUInt32BE(16),height=b.readUInt32BE(20);if(!width||!height||width>maxEdge||height>maxEdge)throw Error("Unexpected PNG dimensions");return {width,height};}
export async function rasterPage(pdf:Buffer,page:number,longEdge:number){
 if(![1200,1800,2400].includes(longEdge)||!Number.isInteger(page)||page<1||page>800||pdf.length>64*1024*1024)throw Error("Invalid raster request");
 const dir=await mkdtemp(path.join(tmpdir(),"puzzle-cover-"));
 try{const input=path.join(dir,"source.pdf"),out=path.join(dir,"page");await writeFile(input,pdf,{flag:"wx"});
 try{await exec(process.env.PUZZLE_PDFTOPPM||"pdftoppm",["-f",String(page),"-l",String(page),"-singlefile","-scale-to",String(longEdge),"-png",input,out],{timeout:30000,maxBuffer:1024*1024,windowsHide:true});}catch{throw Error("PNG renderer unavailable or failed. Install Poppler pdftoppm and set PUZZLE_PDFTOPPM if needed.");}
 const b=await readFile(out+".png"),d=pngSize(b);if(Math.max(d.width,d.height)!==longEdge||b.length>24*1024*1024)throw Error("Rendered image dimensions do not match request");return b;
 }finally{await rm(dir,{recursive:true,force:true});}
}
function crc32(b:Buffer){let c=0xffffffff;for(const v of b){c^=v;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
export function zipFiles(files:{name:string;buffer:Buffer}[]){
 if(!files.length||files.length>10||new Set(files.map(f=>f.name)).size!==files.length)throw Error("Invalid ZIP entries");
 const local:Buffer[]=[],central:Buffer[]=[];let offset=0;
 for(const f of files){if(!/^[a-z0-9][a-z0-9.-]{0,100}$/.test(f.name)||f.name.includes("..")||f.buffer.length>24*1024*1024)throw Error("Unsafe ZIP entry");const n=Buffer.from(f.name),crc=crc32(f.buffer),l=Buffer.alloc(30),c=Buffer.alloc(46);
 l.writeUInt32LE(0x04034b50);l.writeUInt16LE(20,4);l.writeUInt16LE(33,12);l.writeUInt32LE(crc,14);l.writeUInt32LE(f.buffer.length,18);l.writeUInt32LE(f.buffer.length,22);l.writeUInt16LE(n.length,26);
 c.writeUInt32LE(0x02014b50);c.writeUInt16LE(20,4);c.writeUInt16LE(20,6);c.writeUInt16LE(33,14);c.writeUInt32LE(crc,16);c.writeUInt32LE(f.buffer.length,20);c.writeUInt32LE(f.buffer.length,24);c.writeUInt16LE(n.length,28);c.writeUInt32LE(offset,42);
 local.push(l,n,f.buffer);central.push(c,n);offset+=l.length+n.length+f.buffer.length;
 }
 if(offset>96*1024*1024)throw Error("Marketing ZIP too large");const cd=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16);return Buffer.concat([...local,cd,end]);
}

export async function watermarkSample(png:Buffer,longEdge:number){
 const d=pngSize(png),scale=72/150,w=d.width*scale,h=d.height*scale,doc=new PDFDocument({autoFirstPage:false,margin:0}),chunks:Buffer[]=[];const complete=new Promise<Buffer>((resolve,reject)=>{doc.on("data",c=>chunks.push(c));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject)});
 doc.addPage({size:[w,h],margin:0});doc.image(png,0,0,{width:w,height:h});doc.save().translate(w/2,h/2).rotate(-30).font(fontBytes()).fontSize(Math.min(w,h)*.14).fillColor("#555555").opacity(.23);const text="SAMPLE";doc.text(text,-doc.widthOfString(text)/2,-doc.currentLineHeight()/2,{lineBreak:false});doc.restore();doc.end();return rasterPage(await complete,1,longEdge);
}

export function validateNormalizedPng(png:Buffer){
 const d=pngSize(png,4000);if(png.length>650000||d.width*d.height>12000000)throw Error("Unsafe PNG dimensions");
 let pos=8,ended=false,header=false;const chunks:Buffer[]=[];let channels=0;
 while(pos+12<=png.length){const n=png.readUInt32BE(pos),end=pos+12+n;if(n>650000||end>png.length)throw Error("Invalid PNG chunk");
 const type=png.toString("ascii",pos+4,pos+8),data=png.subarray(pos+8,pos+8+n);
 if(crc32(png.subarray(pos+4,pos+8+n))!==png.readUInt32BE(pos+8+n))throw Error("PNG checksum failed");
 if(type==="IHDR"){if(header||pos!==8||n!==13||data[8]!==8||![2,6].includes(data[9])||data[10]||data[11]||data[12])throw Error("Only non-interlaced RGB/RGBA 8-bit PNG is supported");channels=data[9]===6?4:3;header=true;}
 else if(type==="IDAT"){if(!header||ended)throw Error("Invalid image data");chunks.push(data);}
 else if(type==="IEND"){if(n||end!==png.length)throw Error("Invalid PNG end");ended=true;break;}
 else if(type[0]===type[0].toUpperCase())throw Error("Unsupported critical PNG chunk");
 pos=end;
 }
 if(!header||!ended||!chunks.length)throw Error("Incomplete PNG");
 const row=d.width*channels+1,size=row*d.height;const raw=inflateSync(Buffer.concat(chunks),{maxOutputLength:size});if(raw.length!==size)throw Error("Invalid PNG row data");for(let i=0;i<raw.length;i+=row)if(raw[i]>4)throw Error("Invalid PNG row filter");return d;
}
