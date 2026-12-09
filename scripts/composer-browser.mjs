import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {setTimeout as sleep} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import {mkdir,writeFile} from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import {PrismaClient} from "@prisma/client";
import {classic} from "../src/lib/composer-contract.ts";
import {preset} from "../src/lib/engines/word-search.ts";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");assert.equal(process.env.DATABASE_URL,"postgresql://puzzle_test:local_ci_password@127.0.0.1:5432/puzzle_stabilization");assert.equal(process.env.REDIS_URL,"redis://127.0.0.1:6379/15");
const prisma=new PrismaClient(),origin="http://127.0.0.1:3000";
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href),browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:900}}),page=await context.newPage();
const shots=process.env.STUDIO_SCREENSHOTS;await mkdir(shots,{recursive:true});let worker;
async function api(url,options={},expected=200,ctx=context){const r=await ctx.request.fetch(origin+url,options);assert.equal(r.status(),expected,url+" "+(r.ok()?"":(await r.text()).slice(0,250)));return r.json();}
async function login(ctx,p){const email="composer-"+randomUUID()+"@example.test",password="Disposable-composer-test-password";await prisma.user.create({data:{email,password:await bcrypt.hash(password,10),name:"Composer creator"}});await p.goto(origin+"/login");await p.locator("#login-email").fill(email);await p.locator("#login-password").fill(password);await p.getByRole("button",{name:"Sign In",exact:true}).click();await p.waitForURL(u=>u.pathname==="/dashboard");}
async function waitFor(test,reason){for(let i=0;i<500;i++){if(await test())return;await sleep(200)}throw Error(reason)}
try{
 await login(context,page);
 const input={title:"Composer 20 puzzle acceptance",theme:"animals",targetAudience:"Adults",difficultyLevel:"Easy",puzzleCount:20,productType:"book",layout:{pageSize:"A4",solutionPlacement:"back"},engine:{settings:preset("Easy"),source:{type:"system",id:"animals"},seed:401}};
 const project=await api("/api/projects",{method:"POST",data:{key:randomUUID(),input}},201),id=project.id,base="/api/projects/"+id,layoutUrl=base+"/composer";
 worker=spawn(process.execPath,["--import","tsx","src/workers/generation.worker.ts"],{stdio:"inherit",env:process.env});await api("/api/books/"+id+"/generate",{method:"POST"});await waitFor(async()=> (await prisma.book.findUnique({where:{id}})).status==="ready","20-puzzle job not ready");
 await page.goto(origin+"/projects/"+id+"?tab=layout");await page.getByRole("heading",{name:"Page composer",exact:true}).waitFor();await page.getByLabel("Page size",{exact:true}).selectOption("Letter");await page.getByLabel("Answer pages",{exact:true}).selectOption("separate");await page.getByText("Layout saved.",{exact:true}).waitFor();await waitFor(async()=>{const v=await api(layoutUrl);return v.plan.layout.size==="Letter"&&v.plan.layout.answers==="separate"},"Layout autosave did not persist");
 await page.getByRole("button",{name:"Run preflight",exact:true}).click();await page.getByText("Current revision checked.",{exact:true}).waitFor();await page.screenshot({path:path.join(shots,"p04-composer.png"),fullPage:true});
 const checked=await api(layoutUrl);assert.equal(checked.plan.width,612);assert.equal(checked.plan.pages.length,21);assert.equal(checked.plan.answerPages.length,20);assert.deepEqual(checked.plan.errors,[]);
 const request={bookId:id,revision:checked.plan.revision,token:checked.token,acknowledged:true,key:randomUUID()};
 const saved=await api("/api/exports/studio",{method:"POST",data:request},201);await waitFor(async()=> (await api("/api/exports/"+saved.id)).status==="completed","Export job did not complete");assert.equal((await api("/api/exports/"+saved.id)).files.length,2);
 const again=await api("/api/exports/studio",{method:"POST",data:request},201);assert.equal(again.id,saved.id);
 const download=async(kind,ctx=context)=>ctx.request.get(origin+"/api/exports/"+saved.id+"/download?file="+kind);
 const first=await download("interior");assert.equal(first.status(),200);const bytes=await first.body();assert.ok(bytes.includes(Buffer.from("/FontFile2")));await writeFile(path.join(shots,"p04-letter.pdf"),bytes);
 const answers=await download("answers");assert.equal(answers.status(),200);await writeFile(path.join(shots,"p04-answers.pdf"),await answers.body());
 const next={...classic,size:"6x9",purpose:"print",gutter:18};
 await api(layoutUrl,{method:"PATCH",data:{revision:checked.plan.revision,layout:next}});
 await api("/api/exports/studio",{method:"POST",data:{...request,key:randomUUID()}},409);
 const print=await api(layoutUrl);assert.deepEqual(print.plan.errors,[]);
 const printExport=await api("/api/exports/studio",{method:"POST",data:{bookId:id,revision:print.plan.revision,token:print.token,acknowledged:false,key:randomUUID()}},201);await waitFor(async()=> (await api("/api/exports/"+printExport.id)).status==="completed","Print export job did not complete");
 const printPdf=await context.request.get(origin+"/api/exports/"+printExport.id+"/download");assert.equal(printPdf.status(),200);await writeFile(path.join(shots,"p04-print.pdf"),await printPdf.body());
 assert.deepEqual(await (await download("interior")).body(),bytes);
 const template=await api("/api/templates",{method:"POST",data:{name:"Composer print template",description:"Acceptance",layout:next}},201);
 const version=await api("/api/templates/"+template.id,{method:"PATCH",data:{input:{name:"Updated template",description:"",layout:classic}}},201);assert.notEqual(version.id,template.id);assert.deepEqual((await api(layoutUrl)).plan.layout,next);
 const archived=await api("/api/templates/"+version.id,{method:"PATCH",data:{input:{name:"Updated template",description:"",layout:classic},archive:true}},201);assert.ok(!(await api("/api/templates")).items.some(t=>t.id===version.id));assert.ok((await api("/api/templates?archived=true")).items.some(t=>t.id===archived.id));await api("/api/templates/"+version.id,{method:"PATCH",data:{input:{name:"Stale edit",description:"",layout:classic}}},409);assert.deepEqual((await api(layoutUrl)).plan.layout,next);
 const noAnswers={...classic,answers:"none"};await api(layoutUrl,{method:"PATCH",data:{revision:(await api(layoutUrl)).plan.revision,layout:noAnswers}});const warned=await api(layoutUrl);assert.ok(warned.plan.warnings.length);await api("/api/exports/studio",{method:"POST",data:{bookId:id,revision:warned.plan.revision,token:warned.token,acknowledged:false,key:randomUUID()}},409);await api(layoutUrl,{method:"PATCH",data:{revision:warned.plan.revision,layout:{...noAnswers,body:13}}});await api("/api/exports/studio",{method:"POST",data:{bookId:id,revision:warned.plan.revision,token:warned.token,acknowledged:true,key:randomUUID()}},409);
 const foreign=await browser.newContext(),other=await foreign.newPage();await login(foreign,other);await api(layoutUrl,{},404,foreign);await api("/api/templates/"+template.id,{},404,foreign);await api("/api/exports/"+saved.id,{},404,foreign);assert.equal((await download("interior",foreign)).status(),403);await foreign.close();
 await api("/api/exports/"+printExport.id,{method:"POST",data:{action:"remove",confirm:true}});assert.equal((await api("/api/exports/"+printExport.id)).status,"expired");await api("/api/exports/"+printExport.id,{method:"POST",data:{action:"retry"}});await waitFor(async()=> (await api("/api/exports/"+printExport.id)).status==="completed","Expired snapshot retry failed");
 await page.goto(origin+"/exports/"+saved.id);await page.getByRole("button",{name:"Files",exact:true}).click();await page.getByRole("link",{name:"Download interior",exact:true}).waitFor();await page.screenshot({path:path.join(shots,"p04-export.png"),fullPage:true});
 console.log("PASS Phase 04 measured 20-puzzle layout, separate PDF, immutable revision, stale preflight, print, template versions and ownership");
}finally{if(worker&&worker.exitCode===null&&worker.signalCode===null){const exited=once(worker,"exit");worker.kill("SIGTERM");await Promise.race([exited,sleep(8000)]);if(worker.exitCode===null&&worker.signalCode===null){worker.kill("SIGKILL");await exited;}}await browser.close();await prisma.$disconnect();}
