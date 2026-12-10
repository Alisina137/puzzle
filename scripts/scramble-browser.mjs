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
import {generateScramble,scramblePreset,validateScramble} from "../src/lib/engines/word-scramble.ts";
import {subSeed} from "../src/lib/engines/word-search.ts";
import {snapshotResource} from "../src/modules/library/resource.service.ts";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
const prisma=new PrismaClient(),origin="http://127.0.0.1:3000";
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await context.newPage();
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const shots=process.env.STUDIO_SCREENSHOTS;await mkdir(shots,{recursive:true});let worker;
async function api(url,options={},status=200){const r=await context.request.fetch(origin+url,options);assert.equal(r.status(),status,url+" "+(r.ok()?"":(await r.text()).slice(0,400)));return r.json()}
async function until(fn,message,limit=120000){const start=Date.now();while(Date.now()-start<limit){const result=await fn();if(result)return result;await sleep(250)}throw Error(message)}
function acceptedSeed(base,slot,actual){assert.ok(Array.from({length:12},(_,attempt)=>subSeed(base,slot,attempt)).includes(actual),"Puzzle must use a bounded frozen seed");return actual;}
try{
 await api("/api/generators/word-scramble/preview",{method:"POST",data:{settings:scramblePreset("Easy"),source:{type:"system",id:"animals"},seed:55}},401);
 const email="scramble-"+randomUUID()+"@example.test",password="Disposable-word-scramble-password";
 const owner=await prisma.user.create({data:{email,name:"Scramble tester",password:await bcrypt.hash(password,10)}});
 await page.goto(origin+"/login");await page.locator("#login-email").fill(email);await page.locator("#login-password").fill(password);await page.getByRole("button",{name:"Sign In",exact:true}).click();await page.waitForURL(u=>u.pathname==="/dashboard");
 await page.goto(origin+"/generators");await page.locator('a[href="/generators/word-scramble"]').click();await page.waitForURL(u=>u.pathname==="/generators/word-scramble");
 await page.getByLabel("Difficulty preset").selectOption("Easy");
 await page.getByRole("button",{name:"Generate preview",exact:true}).click();await page.locator('[aria-label="Word Scramble puzzle"]').waitFor();
 await page.getByRole("button",{name:"Show answers",exact:true}).click();await page.locator('[aria-label="Word Scramble with answers"]').waitFor();
 await page.screenshot({path:path.join(shots,"p06-scramble-lab.png"),fullPage:true});
 const settings=scramblePreset("Easy"),source={type:"system",id:"animals"};
 const a=await api("/api/generators/word-scramble/preview",{method:"POST",data:{settings,source,seed:941}});
 const b=await api("/api/generators/word-scramble/preview",{method:"POST",data:{settings,source,seed:941}});
 assert.deepEqual(a.data,b.data);assert.deepEqual(a.answer,b.answer);assert.deepEqual(validateScramble(a.data,a.answer),[]);
 await api("/api/generators/word-scramble/preview",{method:"POST",data:{settings:{...settings,count:40},source,seed:941}},400);
 await api("/api/generators/word-scramble/preview",{method:"POST",data:{settings,source:{type:"resource",id:randomUUID()},seed:941}},404);
 await page.getByRole("button",{name:"Create Word Scramble project"}).click();await page.waitForURL(u=>u.pathname==="/projects/new");
 await page.getByRole("button",{name:"Continue",exact:true}).click();
 assert.equal(await page.getByLabel("Puzzle engine").inputValue(),"word-scramble");assert.equal(await page.getByLabel("Difficulty").inputValue(),"Easy");
 await page.screenshot({path:path.join(shots,"p06-scramble-wizard.png"),fullPage:true});
 const engine={type:"word-scramble",settings,source,seed:941};
 const input={title:"Verified Word Scramble Book",theme:"animals",targetAudience:"Adults",difficultyLevel:"Easy",puzzleCount:10,productType:"book",layout:{pageSize:"A4",solutionPlacement:"back"},engine};
 const project=await api("/api/projects",{method:"POST",data:{key:randomUUID(),input}},201);
 const repeat=await api("/api/books/"+project.id+"/generate",{method:"POST"});
 worker=spawn(process.execPath,["--import","tsx","src/workers/generation.worker.ts"],{stdio:"inherit",env:process.env});
 await until(async()=>{const p=await prisma.book.findUnique({where:{id:project.id}});return p?.status==="ready"&&p},"Word Scramble worker generation did not complete");
 const book=await prisma.book.findUniqueOrThrow({where:{id:project.id},include:{bookPuzzles:{include:{puzzle:true,puzzleVersion:true,solution:true},orderBy:{position:"asc"}}}});
 assert.equal(book.bookPuzzles.length,10);
 const snapshot=await snapshotResource(owner.id,source);
 for(let i=0;i<10;i++){const slot=book.bookPuzzles[i];assert.equal(slot.puzzle.type,"wordscramble");assert.deepEqual(validateScramble(slot.puzzleVersion.data,slot.solution.data),[]);const expected=generateScramble(settings,snapshot.entries,acceptedSeed(engine.seed,i,slot.puzzleVersion.data.seed));assert.deepEqual(slot.puzzleVersion.data.items,expected.data.items);}
 await page.goto(origin+"/projects/"+project.id);
 await page.getByLabel("Word Scramble puzzle").first().waitFor();
 await page.getByRole("button",{name:"Solutions",exact:true}).click();await page.getByLabel("Word Scramble with answers").first().waitFor();
 await page.screenshot({path:path.join(shots,"p06-scramble-solutions.png"),fullPage:true});
 const url="/api/projects/"+project.id,first=book.bookPuzzles[0],current=await api(url),versions=url+"/puzzles/"+first.id+"/versions";
 const candidate=await api(versions,{method:"POST",data:{action:"prepare",revision:current.updatedAt}});
 assert.deepEqual(validateScramble(candidate.data,candidate.answer),[]);
 await api(versions,{method:"POST",data:{action:"accept",id:candidate.id,revision:current.updatedAt}});
 const updated=await api(url);
 await api("/api/books/"+project.id+"/puzzles/reorder",{method:"PATCH",data:{order:book.bookPuzzles.map(p=>p.id).reverse(),revision:updated.updatedAt}});
 const measured=await api(url+"/composer");assert.deepEqual(measured.plan.errors,[]);
 assert.equal(measured.plan.pages.length,21);
 assert.ok(measured.plan.pages.flatMap(p=>p.blocks).every(b=>b.scramble?.rows.length===settings.count));
 const exportRow=await api("/api/exports/studio",{method:"POST",data:{bookId:project.id,revision:measured.plan.revision,token:measured.token,acknowledged:!!measured.plan.warnings.length,key:randomUUID()}},201);
 await until(async()=>{const x=await prisma.export.findUnique({where:{id:exportRow.id}});return x?.status==="completed"},"Scramble PDF export did not finish");
 const pdf=await context.request.get(origin+"/api/exports/"+exportRow.id+"/download?file=interior");assert.equal(pdf.status(),200);assert.equal((await pdf.body()).subarray(0,5).toString(),"%PDF-");
 await page.setViewportSize({width:390,height:844});await page.goto(origin+"/generators/word-scramble");await page.getByRole("button",{name:"Generate preview"}).click();await page.getByLabel("Word Scramble puzzle").waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Word Scramble Lab causes mobile horizontal overflow");
 await page.screenshot({path:path.join(shots,"p06-scramble-phone.png"),fullPage:true});
 assert.deepEqual(errors,[]);
 console.log("PASS Phase 06: auth and private sources, deterministic scramble, rejection of malformed inputs, wizard, worker, versions, reorder, answers, vector PDF and 390px viewport");
}finally{
 if(worker&&worker.exitCode===null&&worker.signalCode===null){const exited=once(worker,"exit");worker.kill("SIGTERM");await Promise.race([exited,sleep(8000)]);if(worker.exitCode===null&&worker.signalCode===null){worker.kill("SIGKILL");await exited;}}
 await browser.close();await prisma.$disconnect();
}
