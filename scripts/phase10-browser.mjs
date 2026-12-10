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
import {generateNonogram,validateNonogram,solveNonogram} from "../src/lib/engines/nonogram.ts";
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
 await api("/api/generators/nonogram/preview",{method:"POST",data:{settings:{size:5,difficulty:"Easy",symmetric:false},seed:33}},401);
 const email="nonogram-"+randomUUID()+"@example.test",password="Disposable-nonogram-password",owner=await prisma.user.create({data:{email,name:"Nonogram tester",password:await bcrypt.hash(password,10)}});
 await page.goto(origin+"/login");await page.locator("#login-email").fill(email);await page.locator("#login-password").fill(password);await page.getByRole("button",{name:"Sign In",exact:true}).click();await page.waitForURL(u=>u.pathname==="/dashboard");
 worker=spawn(process.execPath,["--import","tsx","src/workers/generation.worker.ts"],{stdio:"inherit",env:process.env});
 for(const size of [5,10,15]){
  const difficulty=size===5?"Easy":size===10?"Medium":"Hard",settings={size,difficulty,symmetric:true},seed=4219+size;
  await page.goto(origin+"/generators");await page.locator('a[href="/generators/nonogram"]').click();await page.waitForURL(u=>u.pathname==="/generators/nonogram");
  await page.getByLabel("Nonogram grid size").selectOption(String(size));await page.getByLabel("Nonogram difficulty").selectOption(difficulty);
  await page.getByRole("button",{name:"Generate preview",exact:true}).click();await page.getByLabel("Nonogram puzzle").waitFor();
  await page.getByRole("button",{name:"Show solution",exact:true}).click();await page.getByLabel("Nonogram solution").waitFor();
  await page.screenshot({path:path.join(shots,"p10-nonogram-"+size+"-lab.png"),fullPage:true});
  const a=await api("/api/generators/nonogram/preview",{method:"POST",data:{settings,seed}});
  const b=await api("/api/generators/nonogram/preview",{method:"POST",data:{settings,seed}});
  assert.deepEqual(a.data,b.data);assert.deepEqual(a.answer,b.answer);assert.deepEqual(validateNonogram(a.data,a.answer),[]);assert.equal(solveNonogram(a.data).count,1);
  await api("/api/generators/nonogram/preview",{method:"POST",data:{settings:{...settings,size:7},seed}},400);
  const badInput={title:"Invalid Nonogram size",theme:"animals",targetAudience:"Adults",difficultyLevel:difficulty,puzzleCount:1,productType:"worksheet",layout:{pageSize:"A4",solutionPlacement:"back"},engine:{type:"nonogram",settings:{...settings,size:7},seed}};
  await api("/api/projects",{method:"POST",data:{key:randomUUID(),input:badInput}},400);
  await page.getByRole("button",{name:"Create Nonogram project"}).click();await page.waitForURL(u=>u.pathname==="/projects/new");
  await page.getByLabel("Project title").waitFor();
  await until(async()=>{const title=await page.getByLabel("Project title").inputValue();return title.includes("Nonogram")}, "Nonogram wizard title not restored");
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  assert.equal(await page.getByLabel("Puzzle engine").inputValue(),"nonogram");
  assert.equal(await page.getByLabel("Nonogram difficulty").inputValue(),difficulty);
  assert.equal(await page.getByLabel("Nonogram grid size").inputValue(),String(size));
  await page.screenshot({path:path.join(shots,"p10-nonogram-"+size+"-wizard.png"),fullPage:true});
  const baseSeed=61203+size,engine={type:"nonogram",settings,seed:baseSeed},input={title:"Verified Nonogram "+size+"x"+size,theme:"animals",targetAudience:"Adults",difficultyLevel:difficulty,puzzleCount:10,productType:"book",layout:{pageSize:"A4",solutionPlacement:"back"},engine};
  const project=await api("/api/projects",{method:"POST",data:{key:randomUUID(),input}},201);
  await api("/api/books/"+project.id+"/generate",{method:"POST"});
  await until(async()=>{const p=await prisma.book.findUnique({where:{id:project.id}});if(p?.status==="failed")throw Error("Nonogram worker failed for "+size);return p?.status==="ready"?p:null},"Nonogram worker timed out");
  const book=await prisma.book.findUniqueOrThrow({where:{id:project.id},include:{bookPuzzles:{include:{puzzle:true,puzzleVersion:true,solution:true},orderBy:{position:"asc"}}}});
  assert.equal(book.bookPuzzles.length,10);
  for(let i=0;i<10;i++){const slot=book.bookPuzzles[i];assert.equal(slot.puzzle.type,"nonogram");assert.deepEqual(validateNonogram(slot.puzzleVersion.data,slot.solution.data),[]);const expected=generateNonogram(settings,null,acceptedSeed(baseSeed,i,slot.puzzleVersion.data.seed));assert.deepEqual(slot.puzzleVersion.data,JSON.parse(JSON.stringify({...expected.data,_studioAnswer:expected.answer})));}
  await page.goto(origin+"/projects/"+project.id);await page.getByLabel("Nonogram puzzle").first().waitFor();await page.getByRole("button",{name:"Solutions",exact:true}).click();await page.getByLabel("Nonogram solution").first().waitFor();
  await page.screenshot({path:path.join(shots,"p10-nonogram-"+size+"-solutions.png"),fullPage:true});
  const url="/api/projects/"+project.id,first=book.bookPuzzles[0],old=await api(url),versions=url+"/puzzles/"+first.id+"/versions";
  const candidate=await api(versions,{method:"POST",data:{action:"prepare",revision:old.updatedAt}});assert.deepEqual(validateNonogram(candidate.data,candidate.answer),[]);
  await api(versions,{method:"POST",data:{action:"accept",id:candidate.id,revision:old.updatedAt}});
  const updated=await api(url);
  await api("/api/books/"+project.id+"/puzzles/reorder",{method:"PATCH",data:{order:book.bookPuzzles.map(p=>p.id).reverse(),revision:updated.updatedAt}});
  const measured=await api(url+"/composer");assert.deepEqual(measured.plan.errors,[]);assert.equal(measured.plan.pages.length,21);
  assert.ok(measured.plan.pages.flatMap(p=>p.blocks).every(b=>b.nonogram?.size===size));
  const exportRow=await api("/api/exports/studio",{method:"POST",data:{bookId:project.id,revision:measured.plan.revision,token:measured.token,acknowledged:!!measured.plan.warnings.length,key:randomUUID()}},201);
  await until(async()=>{const row=await prisma.export.findUnique({where:{id:exportRow.id}});return row?.status==="completed"},"Nonogram PDF export did not complete");
  const pdf=await context.request.get(origin+"/api/exports/"+exportRow.id+"/download?file=interior");assert.equal(pdf.status(),200);assert.equal((await pdf.body()).subarray(0,5).toString(),"%PDF-");
  await page.setViewportSize({width:390,height:844});await page.goto(origin+"/generators/nonogram");await page.getByRole("button",{name:"Generate preview"}).click();await page.getByLabel("Nonogram puzzle").waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Nonogram "+size+" causes mobile overflow");
  await page.screenshot({path:path.join(shots,"p10-nonogram-"+size+"-phone.png"),fullPage:true});await page.setViewportSize({width:1440,height:900});
 }
 assert.deepEqual(errors,[]);
 console.log("PASS Phase 10: Nonogram 5x5, 10x10 and 15x15 authenticated Lab, presets, seed, uniqueness, wizard, worker, versions, reorder, solutions, vector PDFs and mobile widths");
}finally{
 if(worker&&worker.exitCode===null&&worker.signalCode===null){const exit=once(worker,"exit");worker.kill("SIGTERM");await Promise.race([exit,sleep(8000)]);if(worker.exitCode===null&&worker.signalCode===null){worker.kill("SIGKILL");await exit;}}
 await browser.close();await prisma.$disconnect();
}
