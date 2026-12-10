import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {setTimeout as sleep} from "node:timers/promises";
import {pathToFileURL} from "node:url";
import {mkdir} from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import {PrismaClient} from "@prisma/client";
import {generateMirror,validateMirror} from "../src/lib/engines/mirror-drawing.ts";
import {subSeed} from "../src/lib/engines/word-search.ts";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
const prisma=new PrismaClient(),origin="http://127.0.0.1:3000";
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await context.newPage();
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const shots=process.env.STUDIO_SCREENSHOTS;await mkdir(shots,{recursive:true});let worker;
async function api(url,options={},status=200){const r=await context.request.fetch(origin+url,options);assert.equal(r.status(),status,url+" "+(r.ok()?"":(await r.text()).slice(0,400)));return r.json()}
async function until(fn,message,limit=120000){const start=Date.now();while(Date.now()-start<limit){const found=await fn();if(found)return found;await sleep(250)}throw Error(message)}
function acceptedSeed(base,slot,actual){assert.ok(Array.from({length:12},(_,attempt)=>subSeed(base,slot,attempt)).includes(actual),"Puzzle must use a bounded frozen seed");return actual;}
try{
 await api("/api/generators/mirror-drawing/preview",{method:"POST",data:{settings:{size:8,difficulty:"Easy",axis:"vertical"},seed:33}},401);
 const email="mirror-drawing-"+randomUUID()+"@example.test",password="Disposable-mirror-drawing-password",owner=await prisma.user.create({data:{email,name:"Mirror Drawing tester",password:await bcrypt.hash(password,10)}});
 await page.goto(origin+"/login");await page.locator("#login-email").fill(email);await page.locator("#login-password").fill(password);await page.getByRole("button",{name:"Sign In",exact:true}).click();await page.waitForURL(u=>u.pathname==="/dashboard");
 const geometry={size:8,axis:"vertical",description:"Original two-line angular half outline",segments:[[[4,1],[2,3]],[[2,3],[4,6]]]},assetInput={name:"Original test asset",geometry,rights:{kind:"own",note:"Created for isolated browser test",attested:true}};
 await api("/api/library/visual-assets",{method:"POST",data:{...assetInput,rights:{...assetInput.rights,attested:false}}},400);
 await api("/api/library/visual-assets",{method:"POST",data:{...assetInput,geometry:{...geometry,segments:[[[7,1],[2,3]],geometry.segments[1]]}}},400);
 const asset=await api("/api/library/visual-assets",{method:"POST",data:assetInput},201);
 assert.ok((await api("/api/library/visual-assets")).items.some(x=>x.id===asset.id));
 const settings0={size:8,axis:"vertical",difficulty:"Easy"};
 const privatePreview=await api("/api/generators/mirror-drawing/preview",{method:"POST",data:{settings:settings0,assetId:asset.id,seed:42}});
 assert.deepEqual(privatePreview.data.segments,geometry.segments);
 await api("/api/generators/mirror-drawing/preview",{method:"POST",data:{settings:{...settings0,axis:"horizontal"},assetId:asset.id,seed:42}},400);
 const stranger=await browser.newContext(),strangerPage=await stranger.newPage();
 const strangerEmail="mirror-other-"+randomUUID()+"@example.test";await prisma.user.create({data:{email:strangerEmail,name:"Other owner",password:await bcrypt.hash(password,10)}});
 await strangerPage.goto(origin+"/login");await strangerPage.locator("#login-email").fill(strangerEmail);await strangerPage.locator("#login-password").fill(password);await strangerPage.getByRole("button",{name:"Sign In",exact:true}).click();await strangerPage.waitForURL(u=>u.pathname==="/dashboard");
 const otherAssets=await stranger.request.get(origin+"/api/library/visual-assets");assert.equal(otherAssets.status(),200);assert.equal((await otherAssets.json()).items.length,0);
 const otherPreview=await stranger.request.post(origin+"/api/generators/mirror-drawing/preview",{data:{settings:settings0,assetId:asset.id,seed:42}});assert.equal(otherPreview.status(),404);
 await stranger.close();
 const privateInput={title:"Private Mirror Drawing worksheet",theme:"animals",targetAudience:"Adults",difficultyLevel:"Easy",puzzleCount:1,productType:"worksheet",layout:{pageSize:"A4",solutionPlacement:"back"},engine:{type:"mirror-drawing",settings:settings0,assetId:asset.id,seed:42}};
 await api("/api/projects",{method:"POST",data:{key:randomUUID(),input:{...privateInput,puzzleCount:2}}},400);
 const privateProject=await api("/api/projects",{method:"POST",data:{key:randomUUID(),input:privateInput}},201);
 worker=spawn(process.execPath,["--import","tsx","src/workers/generation.worker.ts"],{stdio:"inherit",env:process.env});
 await api("/api/books/"+privateProject.id+"/generate",{method:"POST"});
 await until(async()=>{const b=await prisma.book.findUnique({where:{id:privateProject.id}});if(b?.status==="failed")throw Error("Private asset generation failed");return b?.status==="ready"?b:null},"Private asset worker timed out");
 const privateBook=await prisma.book.findUniqueOrThrow({where:{id:privateProject.id},include:{bookPuzzles:{include:{puzzleVersion:true,solution:true}}}});assert.deepEqual(privateBook.bookPuzzles[0].puzzleVersion.data.segments,geometry.segments);
 assert.deepEqual(validateMirror(privateBook.bookPuzzles[0].puzzleVersion.data,privateBook.bookPuzzles[0].solution.data),[]);
 await page.goto(origin+"/library/visual-assets");await page.getByRole("heading",{name:"Original test asset"}).waitFor();
 await page.screenshot({path:path.join(shots,"p11-private-assets.png"),fullPage:true});
 for(const size of [8,12,16]){
  const difficulty=size===8?"Easy":size===12?"Medium":"Hard",settings={size,difficulty,axis:"horizontal"},seed=4219+size;
  await page.goto(origin+"/generators");await page.locator('a[href="/generators/mirror-drawing"]').click();await page.waitForURL(u=>u.pathname==="/generators/mirror-drawing");
  await page.getByLabel("Mirror Drawing grid size").selectOption(String(size));await page.getByLabel("Mirror Drawing difficulty").selectOption(difficulty);await page.getByLabel("Mirror Drawing axis").selectOption(settings.axis);
  await page.getByRole("button",{name:"Generate preview",exact:true}).click();await page.getByLabel("Mirror Drawing puzzle").waitFor();
  await page.getByRole("button",{name:"Show solution",exact:true}).click();await page.getByLabel("Mirror Drawing solution").waitFor();
  await page.screenshot({path:path.join(shots,"p11-mirror-drawing-"+size+"-lab.png"),fullPage:true});
  const a=await api("/api/generators/mirror-drawing/preview",{method:"POST",data:{settings,seed}});
  const b=await api("/api/generators/mirror-drawing/preview",{method:"POST",data:{settings,seed}});
  assert.deepEqual(a.data,b.data);assert.deepEqual(a.answer,b.answer);assert.deepEqual(validateMirror(a.data,a.answer),[]);
  await api("/api/generators/mirror-drawing/preview",{method:"POST",data:{settings:{...settings,size:9},seed}},400);
  const badInput={title:"Invalid Mirror Drawing size",theme:"animals",targetAudience:"Adults",difficultyLevel:difficulty,puzzleCount:1,productType:"worksheet",layout:{pageSize:"A4",solutionPlacement:"back"},engine:{type:"mirror-drawing",settings:{...settings,size:9},seed}};
  await api("/api/projects",{method:"POST",data:{key:randomUUID(),input:badInput}},400);
  await page.getByRole("button",{name:"Create Mirror Drawing project"}).click();await page.waitForURL(u=>u.pathname==="/projects/new");
  await page.getByLabel("Project title").waitFor();
  await until(async()=>{const title=await page.getByLabel("Project title").inputValue();return title.includes("Mirror Drawing")}, "Mirror Drawing wizard title not restored");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  assert.equal(await page.getByLabel("Puzzle engine").inputValue(),"mirror-drawing");
  assert.equal(await page.getByLabel("Mirror Drawing difficulty").inputValue(),difficulty);
  assert.equal(await page.getByLabel("Mirror Drawing grid size").inputValue(),String(size));assert.equal(await page.getByLabel("Mirror Drawing axis").inputValue(),settings.axis);
  await page.screenshot({path:path.join(shots,"p11-mirror-drawing-"+size+"-wizard.png"),fullPage:true});
  const baseSeed=61203+size,engine={type:"mirror-drawing",settings,seed:baseSeed},input={title:"Verified Mirror Drawing "+size+"x"+size,theme:"animals",targetAudience:"Adults",difficultyLevel:difficulty,puzzleCount:10,productType:"book",layout:{pageSize:"A4",solutionPlacement:"back"},engine};
  const project=await api("/api/projects",{method:"POST",data:{key:randomUUID(),input}},201);
  await api("/api/books/"+project.id+"/generate",{method:"POST"});
  await until(async()=>{const p=await prisma.book.findUnique({where:{id:project.id}});if(p?.status==="failed")throw Error("Mirror Drawing worker failed for "+size);return p?.status==="ready"?p:null},"Mirror Drawing worker timed out");
  const book=await prisma.book.findUniqueOrThrow({where:{id:project.id},include:{bookPuzzles:{include:{puzzle:true,puzzleVersion:true,solution:true},orderBy:{position:"asc"}}}});
  assert.equal(book.bookPuzzles.length,10);
  for(let i=0;i<10;i++){const slot=book.bookPuzzles[i];assert.equal(slot.puzzle.type,"mirrordrawing");assert.deepEqual(validateMirror(slot.puzzleVersion.data,slot.solution.data),[]);const expected=generateMirror(settings,null,acceptedSeed(baseSeed,i,slot.puzzleVersion.data.seed));assert.deepEqual(slot.puzzleVersion.data,JSON.parse(JSON.stringify({...expected.data,_studioAnswer:expected.answer})));}
  await page.goto(origin+"/projects/"+project.id);await page.getByLabel("Mirror Drawing puzzle").first().waitFor();await page.getByRole("button",{name:"Solutions",exact:true}).click();await page.getByLabel("Mirror Drawing solution").first().waitFor();
  await page.screenshot({path:path.join(shots,"p11-mirror-drawing-"+size+"-solutions.png"),fullPage:true});
  const url="/api/projects/"+project.id,first=book.bookPuzzles[0],old=await api(url),versions=url+"/puzzles/"+first.id+"/versions";
  const candidate=await api(versions,{method:"POST",data:{action:"prepare",revision:old.updatedAt}});assert.deepEqual(validateMirror(candidate.data,candidate.answer),[]);
  await api(versions,{method:"POST",data:{action:"accept",id:candidate.id,revision:old.updatedAt}});
  const updated=await api(url);
  await api("/api/books/"+project.id+"/puzzles/reorder",{method:"PATCH",data:{order:book.bookPuzzles.map(p=>p.id).reverse(),revision:updated.updatedAt}});
  const measured=await api(url+"/composer");assert.deepEqual(measured.plan.errors,[]);assert.equal(measured.plan.pages.length,21);
  assert.ok(measured.plan.pages.flatMap(p=>p.blocks).every(b=>b.mirror?.size===size));
  const exportRow=await api("/api/exports/studio",{method:"POST",data:{bookId:project.id,revision:measured.plan.revision,token:measured.token,acknowledged:!!measured.plan.warnings.length,key:randomUUID()}},201);
  await until(async()=>{const row=await prisma.export.findUnique({where:{id:exportRow.id}});return row?.status==="completed"},"Mirror Drawing PDF export did not complete");
  const pdf=await context.request.get(origin+"/api/exports/"+exportRow.id+"/download?file=interior");assert.equal(pdf.status(),200);assert.equal((await pdf.body()).subarray(0,5).toString(),"%PDF-");
  await page.setViewportSize({width:390,height:844});await page.goto(origin+"/generators/mirror-drawing");await page.getByRole("button",{name:"Generate preview"}).click();await page.getByLabel("Mirror Drawing puzzle").waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Mirror Drawing "+size+" causes mobile overflow");
  await page.screenshot({path:path.join(shots,"p11-mirror-drawing-"+size+"-phone.png"),fullPage:true});await page.setViewportSize({width:1440,height:900});
 }
 assert.deepEqual(errors,[]);
 console.log("PASS Phase 11: Mirror Drawing 8x8, 12x12 and 16x16 authenticated Lab, presets, seed, reflection, wizard, worker, versions, reorder, solutions, vector PDFs and mobile widths");
}finally{
 if(worker&&worker.exitCode===null&&worker.signalCode===null){const exit=once(worker,"exit");worker.kill("SIGTERM");await Promise.race([exit,sleep(8000)]);if(worker.exitCode===null&&worker.signalCode===null){worker.kill("SIGKILL");await exit;}}
 await browser.close();await prisma.$disconnect();
}
