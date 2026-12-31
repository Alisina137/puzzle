// Synthetic, isolated database acceptance for Phase 20. Never run on live data.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {PrismaClient} from "@prisma/client";
import {dashboardSummary} from "../src/modules/dashboard-summary.ts";
import {resourcePage,resourceSummaries} from "../src/modules/library/resource.service.ts";
import {exportPage} from "../src/modules/export/export-list.ts";
import {productionPage,bundleSourcePage} from "../src/modules/production/production-list.ts";
import {resourcePrefix} from "../src/lib/engines/resource-contract.ts";

assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
assert.ok([
 "postgresql://puzzle_test:local_ci_password@127.0.0.1:5432/puzzle_stabilization",
 "postgresql://puzzle_test@127.0.0.1:55439/puzzle_phase20"
].includes(process.env.DATABASE_URL),"Refusing non-isolated database");
const db=new PrismaClient(),tag="p20-"+randomUUID(),owner=tag+"-owner",other=tag+"-other",n=1000;
const id=(kind,i)=>tag+"-"+kind+"-"+String(i).padStart(4,"0");
const input={kind:"word-lists",name:"Words",description:"Test",category:"Test",tags:[],locale:"en",rights:{kind:"own",note:"Synthetic fixture",attested:true},words:["APPLE"],strip:false,listIds:[]};
const meta=(i,revision=1,archived=false)=>resourcePrefix+JSON.stringify({input:{...input,name:"Words "+String(i).padStart(4,"0")},root:id("root",i),revision,archived,date:"2026-01-01T00:00:00.000Z"});
try{
 await db.user.createMany({data:[{id:owner,email:owner+"@example.test"},{id:other,email:other+"@example.test"}]});
 await db.book.createMany({data:Array.from({length:n},(_,i)=>({id:id("book",i),userId:owner,title:"Book "+String(i).padStart(4,"0"),theme:"animals",puzzleCount:i===2?1:0,status:i===0?"failed":i===1?"pending":"ready"}))});
 await db.book.create({data:{id:id("foreign-book",0),userId:other,title:"Foreign",theme:"animals",puzzleCount:0,status:"failed"}});
 await db.customWordList.createMany({data:Array.from({length:n},(_,i)=>({id:id("word",i),userId:owner,name:"Words",description:meta(i),words:["APPLE"]}))});
 await db.customWordList.create({data:{id:id("word-new",0),userId:owner,name:"Words",description:meta(0,2,true),words:["APPLE"]}});
 await db.customWordList.create({data:{id:id("foreign-word",0),userId:other,name:"Foreign",description:meta(9999),words:["APPLE"]}});
 await db.export.createMany({data:Array.from({length:n},(_,i)=>({id:id("export",i),userId:owner,bookId:id("book",i),format:"studio-pdf",status:i===0?"failed":"completed",options:{studio:1,plan:{title:"Book "+String(i).padStart(4,"0"),revision:"2026-01-01T00:00:00.000Z",pages:[]},files:[{kind:"interior",bytes:100}]}}))});
 await db.export.create({data:{id:id("foreign-export",0),userId:other,bookId:id("foreign-book",0),format:"pdf",status:"completed"}});
 const recipeId=id("recipe",0);
 await db.productionRecipe.createMany({data:Array.from({length:n},(_,i)=>({id:id("recipe",i),userId:owner,name:"Recipe "+String(i).padStart(4,"0"),config:{variants:[]}}))});
 await db.productionBatch.createMany({data:Array.from({length:n},(_,i)=>({id:id("batch",i),userId:owner,recipeId,name:"Batch "+String(i).padStart(4,"0"),requestHash:"test",config:{},status:"completed"}))});
 await db.productionBundle.createMany({data:Array.from({length:n},(_,i)=>({id:id("bundle",i),userId:owner,title:"Bundle "+String(i).padStart(4,"0"),requestHash:"test",config:{}}))});
 const d=await dashboardSummary(owner);
 assert.equal(d.activeProjects,n);assert.equal(d.activeJobs,1);assert.equal(d.needsReview,2);assert.equal(d.recent.length,6);assert.equal(d.recentJobs.length,1);
 const opts={archived:false,kind:"word-lists",search:"",sort:"name",page:50};
 const last=await resourcePage(owner,opts);assert.equal(last.total,999);assert.equal(last.items.length,19);
 const first=await resourcePage(owner,{...opts,page:1});assert.equal(first.items.length,20);assert.ok(!first.items.some(r=>r.root===id("root",0)));
 assert.equal((await resourcePage(owner,{...opts,archived:true,page:1})).total,1);
 assert.equal((await resourcePage(owner,{...opts,search:"0999",page:1})).total,1);
 assert.equal((await resourceSummaries(owner,[id("foreign-word",0)])).length,0);
 const exp=await exportPage(owner,{search:"",format:"",status:"",page:50});assert.equal(exp.total,n);assert.equal(exp.items.length,20);
 assert.equal((await exportPage(owner,{search:"0999",format:"",status:"",page:1})).total,1);
 assert.equal((await exportPage(owner,{search:"",format:"",status:"failed",page:1})).total,1);
 assert.equal((await exportPage(other,{search:"",format:"",status:"",page:1})).total,1);
 for(const kind of ["recipes","batches","bundles"]){
  const p=await productionPage(owner,kind,{page:50,search:"",status:"",archived:false});
  assert.equal(p.total,n);assert.equal(p.items.length,20);
  const filtered=await productionPage(owner,kind,{page:1,search:"0999",status:"",archived:false});assert.equal(filtered.total,1);
  assert.equal((await productionPage(other,kind,{page:1,search:"",status:"",archived:false})).total,0);
 }
 const sources=await bundleSourcePage(owner,50,"");assert.equal(sources.total,999);assert.equal(sources.items.length,19);
 console.log("Phase 20: 1,000-record owner isolation, counts, revisions, filters and pagination passed.");
}finally{
 // Delete only the two exact randomly named fixture accounts created above.
 await db.user.deleteMany({where:{id:{in:[owner,other]},email:{in:[owner+"@example.test",other+"@example.test"]}}}).catch(()=>{});
 await db.$disconnect();await (await import("../src/lib/prisma.ts")).prisma.$disconnect();
}
