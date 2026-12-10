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
import {generateCrossword,crosswordPreset,validateCrossword} from "../src/lib/engines/crossword.ts";
import {generateSecretCode,secretCodePreset,validateSecretCode} from "../src/lib/engines/secret-code.ts";
import {subSeed} from "../src/lib/engines/word-search.ts";
import {snapshotResource} from "../src/modules/library/resource.service.ts";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
const prisma=new PrismaClient(),origin="http://127.0.0.1:3000";
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await context.newPage();
const errors=[];page.on("pageerror",error=>errors.push(error.message));
const shots=process.env.STUDIO_SCREENSHOTS;await mkdir(shots,{recursive:true});
let worker;
async function api(url,options={},status=200){const r=await context.request.fetch(origin+url,options);assert.equal(r.status(),status,url+" "+(r.ok()?"":(await r.text()).slice(0,400)));return r.json()}
async function until(fn,message,limit=120000){const start=Date.now();while(Date.now()-start<limit){const found=await fn();if(found)return found;await sleep(250);}throw Error(message)}
function acceptedSeed(base,slot,actual){assert.ok(Array.from({length:12},(_,attempt)=>subSeed(base,slot,attempt)).includes(actual),"Puzzle must use a bounded frozen seed");return actual;}
try{
 for(const engine of ["crossword","secret-code"])await api("/api/generators/phase07/preview",{method:"POST",data:{engine,settings:engine==="crossword"?crosswordPreset("Easy"):secretCodePreset("Easy"),source:{type:"system",id:"animals"},seed:11}},401);
 const email="phase07-"+randomUUID()+"@example.test",password="Disposable-crossword-secret-code-password";
 const owner=await prisma.user.create({data:{email,name:"Phase07 tester",password:await bcrypt.hash(password,10)}});
 await page.goto(origin+"/login");await page.locator("#login-email").fill(email);await page.locator("#login-password").fill(password);
 await page.getByRole("button",{name:"Sign In",exact:true}).click();await page.waitForURL(u=>u.pathname==="/dashboard");
 const impossible={title:"Invalid decoder alphabet",theme:"animals",targetAudience:"Adults",difficultyLevel:"Easy",puzzleCount:1,productType:"worksheet",layout:{pageSize:"A4",solutionPlacement:"back"},engine:{type:"secret-code",settings:{count:3,minLength:3,maxLength:10,revealed:6},source:{type:"paste",words:["ABAB","BABA","AABB"]},seed:13}};
 await api("/api/projects",{method:"POST",data:{key:randomUUID(),input:impossible}},400);
 worker=spawn(process.execPath,["--import","tsx","src/workers/generation.worker.ts"],{stdio:"inherit",env:process.env});
 const source={type:"system",id:"animals"},snapshot=await snapshotResource(owner.id,source);
 for(const engine of ["crossword","secret-code"]){
  const settings=engine==="crossword"?crosswordPreset("Easy"):secretCodePreset("Easy"),label=engine==="crossword"?"Crossword":"Secret Code",seed=2311;
  const validate=engine==="crossword"?validateCrossword:validateSecretCode;
  await page.goto(origin+"/generators");
  await page.locator('a[href="/generators/'+engine+'"]').click();await page.waitForURL(u=>u.pathname==="/generators/"+engine);
  await page.getByLabel("Difficulty preset").selectOption("Easy");
  await page.getByRole("button",{name:"Generate preview",exact:true}).click();
  await page.getByLabel(engine==="crossword"?"Crossword puzzle":"Secret Code puzzle").waitFor();
  await page.getByRole("button",{name:"Show answers",exact:true}).click();
  await page.getByLabel(engine==="crossword"?"Crossword solution":"Secret Code solution").waitFor();
  await page.screenshot({path:path.join(shots,"p07-"+engine+"-lab.png"),fullPage:true});
  const first=await api("/api/generators/phase07/preview",{method:"POST",data:{engine,settings,source,seed}});
  const second=await api("/api/generators/phase07/preview",{method:"POST",data:{engine,settings,source,seed}});
  assert.deepEqual(first.data,second.data);assert.deepEqual(first.answer,second.answer);assert.deepEqual(validate(first.data,first.answer),[]);
  await api("/api/generators/phase07/preview",{method:"POST",data:{engine,settings:{...settings,count:70},source,seed}},400);
  await api("/api/generators/phase07/preview",{method:"POST",data:{engine,settings,source:{type:"resource",id:randomUUID()},seed}},404);
  await page.getByRole("button",{name:"Create "+label+" project"}).click();
  await page.waitForURL(u=>u.pathname==="/projects/new");
  await page.getByLabel("Project title").waitFor();
  await until(async()=>{const title=await page.getByLabel("Project title").inputValue();return title.includes(label);},"Wizard did not replace stale draft title with "+label);
  await page.getByRole("button",{name:"Continue",exact:true}).click();
  await page.getByLabel("Puzzle engine").waitFor();
  assert.equal(await page.getByLabel("Puzzle engine").inputValue(),engine);
  assert.equal(await page.getByLabel("Difficulty").inputValue(),"Easy");
  await page.screenshot({path:path.join(shots,"p07-"+engine+"-wizard.png"),fullPage:true});
  const frozenSeed=6001,engineConfig={type:engine,settings,source,seed:frozenSeed};
  const input={title:label+" acceptance",theme:"animals",targetAudience:"Adults",difficultyLevel:"Easy",puzzleCount:10,productType:"book",layout:{pageSize:"A4",solutionPlacement:"back"},engine:engineConfig};
  const project=await api("/api/projects",{method:"POST",data:{key:randomUUID(),input}},201);
  await api("/api/books/"+project.id+"/generate",{method:"POST"});
  await until(async()=>{const b=await prisma.book.findUnique({where:{id:project.id}});if(b?.status==="failed")throw Error(label+" worker failed");return b?.status==="ready"?b:null},label+" worker timed out");
  const book=await prisma.book.findUniqueOrThrow({where:{id:project.id},include:{bookPuzzles:{include:{puzzle:true,puzzleVersion:true,solution:true},orderBy:{position:"asc"}}}});
  assert.equal(book.bookPuzzles.length,10);
  for(let i=0;i<10;i++){const slot=book.bookPuzzles[i];assert.equal(slot.puzzle.type,engine==="crossword"?"crossword":"secretcode");assert.deepEqual(validate(slot.puzzleVersion.data,slot.solution.data),[]);
   const expected=engine==="crossword"?generateCrossword(settings,snapshot.entries,acceptedSeed(frozenSeed,i,slot.puzzleVersion.data.seed)):generateSecretCode(settings,snapshot.entries,acceptedSeed(frozenSeed,i,slot.puzzleVersion.data.seed));
   assert.deepEqual(slot.puzzleVersion.data,JSON.parse(JSON.stringify({...expected.data,_studioAnswer:expected.answer})));
  }
  await page.goto(origin+"/projects/"+project.id);
  await page.getByLabel(engine==="crossword"?"Crossword puzzle":"Secret Code puzzle").first().waitFor();
  await page.getByRole("button",{name:"Solutions",exact:true}).click();
  await page.getByLabel(engine==="crossword"?"Crossword solution":"Secret Code solution").first().waitFor();
  await page.screenshot({path:path.join(shots,"p07-"+engine+"-solutions.png"),fullPage:true});
  const url="/api/projects/"+project.id,firstSlot=book.bookPuzzles[0],old=await api(url),versions=url+"/puzzles/"+firstSlot.id+"/versions";
  const candidate=await api(versions,{method:"POST",data:{action:"prepare",revision:old.updatedAt}});
  assert.deepEqual(validate(candidate.data,candidate.answer),[]);
  await api(versions,{method:"POST",data:{action:"accept",id:candidate.id,revision:old.updatedAt}});
  const updated=await api(url);
  await api("/api/books/"+project.id+"/puzzles/reorder",{method:"PATCH",data:{order:book.bookPuzzles.map(p=>p.id).reverse(),revision:updated.updatedAt}});
  const measured=await api(url+"/composer");assert.deepEqual(measured.plan.errors,[]);
  assert.equal(measured.plan.pages.length,21);
  const key=engine==="crossword"?"crossword":"secretCode";
  assert.ok(measured.plan.pages.flatMap(p=>p.blocks).every(b=>b[key]),"Measured blocks omit "+key);
  const exported=await api("/api/exports/studio",{method:"POST",data:{bookId:project.id,revision:measured.plan.revision,token:measured.token,acknowledged:!!measured.plan.warnings.length,key:randomUUID()}},201);
  await until(async()=>{const v=await prisma.export.findUnique({where:{id:exported.id}});return v?.status==="completed"},"Phase07 export did not finish");
  const file=await context.request.get(origin+"/api/exports/"+exported.id+"/download?file=interior");assert.equal(file.status(),200);assert.equal((await file.body()).subarray(0,5).toString(),"%PDF-");
  await page.setViewportSize({width:390,height:844});await page.goto(origin+"/generators/"+engine);
  await page.getByRole("button",{name:"Generate preview"}).click();
  await page.getByLabel(engine==="crossword"?"Crossword puzzle":"Secret Code puzzle").waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),label+" mobile horizontal overflow");
  await page.screenshot({path:path.join(shots,"p07-"+engine+"-phone.png"),fullPage:true});
  await page.setViewportSize({width:1440,height:900});
 }
 assert.deepEqual(errors,[]);console.log("PASS Phase 07: Crossword and Secret Code previews, tamper, owner boundaries, wizard, frozen workers, regeneration, reorder, vector PDFs and mobile layouts");
}finally{
 if(worker&&worker.exitCode===null&&worker.signalCode===null){const exit=once(worker,"exit");worker.kill("SIGTERM");await Promise.race([exit,sleep(8000)]);if(worker.exitCode===null&&worker.signalCode===null){worker.kill("SIGKILL");await exit;}}
 await browser.close();await prisma.$disconnect();
}
