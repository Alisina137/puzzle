import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,mkdir,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
import {coverSourceReadiness} from "../src/modules/export/cover-readiness.ts";
import {defaultCover,wrapDimensions,confirmCalculator} from "../src/lib/cover-contract.ts";
import {renderCover} from "../src/modules/pdf/cover-render.ts";
const plan=()=>({title:"Test",width:432,height:648,layout:{purpose:"print",answers:"back"},pages:Array.from({length:24},(_,i)=>({kind:"puzzles",number:i+1,blocks:[]})),answerPages:[],answerRefs:[],errors:[],warnings:[],fontHash:"test",profileVersion:1,sourceDigest:"a",revision:"old"});
test("only current, intact, compatible interiors are eligible",()=>{
 const p=plan();
 assert.equal(coverSourceReadiness(p,{...p,revision:"cover-only"},true).printEligible,true);
 assert.equal(coverSourceReadiness(p,p,true).marketingEligible,true);
 assert.equal(coverSourceReadiness(p,{...p,title:"Changed"},true).printEligible,false);
 assert.match(coverSourceReadiness(p,p,false).reason,/integrity/);
 assert.equal(coverSourceReadiness(p,{...p,title:"Changed"},true).marketingEligible,false);
 for(const q of [{...p,pages:p.pages.slice(0,23)},{...p,layout:{...p.layout,answers:"separate"}},{...p,layout:{...p.layout,purpose:"digital"}}])
  assert.equal(coverSourceReadiness(q,q,true).printEligible,false);
 const short={...p,pages:p.pages.slice(0,2)};
 assert.equal(coverSourceReadiness(short,short,true).marketingEligible,false);
});
test("calculator dimensions are bound to measured trim, paper and page count",()=>{
 const d=wrapDimensions(432,648,24,"white"),p={profile:"kdp-paperback-bw-v1",paper:"white",interiorId:"studio-"+"a".repeat(48),calculatorConfirmed:true,calculatorWidth:d.width/72,calculatorHeight:d.height/72};
 assert.doesNotThrow(()=>confirmCalculator(d,p));
 assert.throws(()=>confirmCalculator(d,{...p,calculatorWidth:p.calculatorWidth+.1}),/do not match/);
 assert.throws(()=>wrapDimensions(432,648,23,"white"),/even-page/);
});
test("actual rendered PDF is verified by size, hash and PDF markers; corruption fails closed",async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),"puzzle-p22-pdf-")),prior=process.env.STORAGE_PATH;
 process.env.STORAGE_PATH=dir;
 try{
  const {fileAvailable}=await import("../src/modules/export/studio-export.ts");
  const id="studio-"+"a".repeat(48),name="12345678-1234-1234-1234-123456789abc-interior.pdf";
  const pdf=await renderCover(defaultCover("Test cover"),432,648),hash=createHash("sha256").update(pdf).digest("hex");
  const file={kind:"interior",name,bytes:pdf.length,sha256:hash},folder=path.join(dir,"studio-exports",id);
  await mkdir(folder,{recursive:true});await writeFile(path.join(folder,name),pdf);
  assert.equal(await fileAvailable(id,file),true);
  const changed=Buffer.from(pdf);changed[20]^=1;await writeFile(path.join(folder,name),changed);
  assert.equal(await fileAvailable(id,file),false);
  await rm(path.join(folder,name));assert.equal(await fileAvailable(id,file),false);
 }finally{if(prior===undefined)delete process.env.STORAGE_PATH;else process.env.STORAGE_PATH=prior;await rm(dir,{recursive:true,force:true});}
});
