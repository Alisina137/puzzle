// Disposable database/storage acceptance. Never point this at an owner database.
import assert from "node:assert/strict";
import {randomUUID,createHash} from "node:crypto";
import {mkdir,writeFile,readFile,rm,mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {PrismaClient} from "@prisma/client";
import {generateWordSearch,preset} from "../src/lib/engines/word-search";
import {classic} from "../src/lib/composer-contract";
import {wrapDimensions} from "../src/lib/cover-contract";
import {currentPlan} from "../src/modules/export/studio-export";
import {renderPlan} from "../src/modules/pdf/composer";
import {coverInventory,createCoverAsset,coverArtifactDetails,downloadCover} from "../src/modules/export/cover.service";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
assert.ok(["postgresql://puzzle_test:local_ci_password@127.0.0.1:5432/puzzle_stabilization","postgresql://puzzle_test@127.0.0.1:55439/puzzle_phase22"].includes(process.env.DATABASE_URL??""),"Refusing non-isolated database");
const dir=await mkdtemp(path.join(tmpdir(),"puzzle-p22-inventory-")),oldStorage=process.env.STORAGE_PATH;
process.env.STORAGE_PATH=dir;
const db=new PrismaClient(),tag=randomUUID(),owner="p22-"+tag,other="p22-other-"+tag,ids:string[]=[];
const words="APPLE BANANA CHERRY DATE ELDER FIG GRAPE HAZEL KIWI LEMON MANGO NECTAR ORANGE PEACH QUINCE RAISIN STRAWBERRY TOMATO WALNUT BERRY".split(" ").map(normalized=>({normalized,display:normalized}));
const sha=(b:Buffer)=>createHash("sha256").update(b).digest("hex");
try{
 await db.user.createMany({data:[{id:owner,email:owner+"@example.test"},{id:other,email:other+"@example.test"}]});
 const layout={...classic,size:"6x9",purpose:"print",front:false,answers:"none"} as const;
 const book=await db.book.create({data:{userId:owner,title:"P22 synthetic print",theme:"test",puzzleCount:24,status:"ready",generationSettings:{_studio:{composer:layout,rightsApproved:true,engine:{type:"word-search"}}}}});
 for(let i=0;i<24;i++){
  const sample=generateWordSearch(preset("Easy"),words,1000+i);
  const puzzle=await db.puzzle.create({data:{type:"wordsearch",data:sample.data}});ids.push(puzzle.id);
  const version=await db.puzzleVersion.create({data:{puzzleId:puzzle.id,versionNumber:1,data:sample.data,isActive:true}});
  await db.bookPuzzle.create({data:{bookId:book.id,puzzleId:puzzle.id,puzzleVersionId:version.id,position:i+1,displayNumber:i+1,solution:{create:{data:sample.answer,isValid:true}}}});
 }
 const {plan,token}=await currentPlan(owner,book.id);assert.deepEqual(plan.errors,[]);
 assert.equal(plan.layout.purpose,"print");
 const pdf=await renderPlan(plan,false);
 assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.subarray(-1024).includes(Buffer.from("%%EOF")));
 const exportId="studio-"+sha(Buffer.from(tag)).slice(0,48),name=randomUUID()+"-interior.pdf",folder=path.join(dir,"studio-exports",exportId);
 await mkdir(folder,{recursive:true});await writeFile(path.join(folder,name),pdf);
 await db.export.create({data:{id:exportId,bookId:book.id,userId:owner,format:"studio-pdf",status:"completed",options:{studio:1,keyDigest:"test",preflight:token,plan,files:[{kind:"interior",name,bytes:pdf.length,sha256:sha(pdf)}]}}});
 const source=(await coverInventory(owner,book.id,"sources",1)).items[0];
 assert.ok(source&&"printEligible" in source&&source.printEligible&&source.marketingEligible);
 const dim=wrapDimensions(plan.width,plan.height,plan.pages.length,"white");
 const profile={profile:"kdp-paperback-bw-v1" as const,paper:"white" as const,interiorId:exportId,calculatorConfirmed:true as const,calculatorWidth:dim.width/72,calculatorHeight:dim.height/72};
 const artifact=await createCoverAsset(owner,book.id,book.updatedAt.toISOString(),"wrap",profile);
 const details=await coverArtifactDetails(owner,artifact.id);assert.equal(details.artifact.available,true);
 const bytes=(await downloadCover(owner,book.id,artifact.id)).buffer;assert.equal(sha(bytes),details.artifact.sha256);
 assert.ok(bytes.subarray(0,5).toString()==="%PDF-");
 await assert.rejects(()=>coverInventory(other,book.id,"sources",1));
 await assert.rejects(()=>coverArtifactDetails(other,artifact.id));
 await db.book.update({where:{id:book.id},data:{title:"Changed interior"}});
 const stale=(await coverInventory(owner,book.id,"sources",1)).items[0];
 assert.ok(stale&&"current" in stale&&!stale.current&&!stale.printEligible);
 const changed=await db.book.findUniqueOrThrow({where:{id:book.id}});
 await assert.rejects(()=>createCoverAsset(owner,book.id,changed.updatedAt.toISOString(),"wrap",profile),/Interior changed/);
 assert.equal(sha((await downloadCover(owner,book.id,artifact.id)).buffer),details.artifact.sha256);
 await writeFile(path.join(folder,name),Buffer.from("corrupt"));
 const broken=(await coverInventory(owner,book.id,"sources",1)).items[0];
 assert.ok(broken&&"available" in broken&&!broken.available);
 console.log("Phase 22 isolated acceptance: measured PDF, verified wrap, stale rejection, ownership, corruption and retained history passed.");
}finally{
 await db.user.deleteMany({where:{id:{in:[owner,other]}}}).catch(()=>{});
 if(ids.length)await db.puzzle.deleteMany({where:{id:{in:ids}}}).catch(()=>{});
 await db.$disconnect();if(oldStorage===undefined)delete process.env.STORAGE_PATH;else process.env.STORAGE_PATH=oldStorage;
 await rm(dir,{recursive:true,force:true});
}
