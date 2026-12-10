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
import {generateMaze,validateMaze} from "../src/lib/engines/maze.ts";
import {subSeed} from "../src/lib/engines/word-search.ts";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
const prisma=new PrismaClient(),origin="http://127.0.0.1:3000";
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await context.newPage();
const errors=[];page.on("pageerror",err=>errors.push(err.message));
const shots=process.env.STUDIO_SCREENSHOTS;await mkdir(shots,{recursive:true});
let worker;
async function api(url,options={},status=200){const r=await context.request.fetch(origin+url,options);assert.equal(r.status(),status,url+" "+(r.ok()?"":(await r.text()).slice(0,400)));return r.json()}
async function eventually(fn,message,limit=120000){const start=Date.now();while(Date.now()-start<limit){const result=await fn();if(result)return result;await sleep(250)}throw Error(message)}
function acceptedSeed(base,slot,actual){assert.ok(Array.from({length:12},(_,attempt)=>subSeed(base,slot,attempt)).includes(actual),"Puzzle must use a bounded frozen seed");return actual;}
try{
 await api("/api/projects",{},401);
 const email="maze-"+randomUUID()+"@example.test",password="Disposable-maze-password";
 const owner=await prisma.user.create({data:{email,password:await bcrypt.hash(password,10),name:"Maze tester"}});
 await page.goto(origin+"/login");await page.locator("#login-email").fill(email);await page.locator("#login-password").fill(password);
 await page.getByRole("button",{name:"Sign In",exact:true}).click();
 await page.waitForURL(u=>u.pathname==="/dashboard");
 await page.goto(origin+"/generators");
 await page.locator('a[href="/generators/maze"]').click();
 await page.waitForURL(u=>u.pathname==="/generators/maze");
 await page.getByLabel("Difficulty preset").selectOption("Hard");
 await page.getByRole("button",{name:"Show answer",exact:true}).click();
 await page.getByRole("img",{name:/Maze with solution/}).waitFor();
 await page.screenshot({path:path.join(shots,"p05-maze-lab.png"),fullPage:true});
 await page.getByRole("link",{name:"Create Maze project",exact:true}).click();
 await page.waitForURL(u=>u.pathname==="/projects/new");
 await page.getByRole("button",{name:/Continue/}).click();
 await page.getByLabel("Puzzle engine").waitFor();assert.equal(await page.getByLabel("Puzzle engine").inputValue(),"maze");
 await page.screenshot({path:path.join(shots,"p05-maze-create.png"),fullPage:true});
 const engine={type:"maze",settings:{rows:14,columns:14,cellStyle:"square"},seed:941};
 const input={title:"Verified Maze Book",theme:"animals",targetAudience:"Adults",difficultyLevel:"Medium",puzzleCount:10,productType:"book",layout:{pageSize:"A4",solutionPlacement:"back"},engine};
 const project=await api("/api/projects",{method:"POST",data:{key:randomUUID(),input}},201);
 await api("/api/books/"+project.id+"/generate",{method:"POST"});
 worker=spawn(process.execPath,["--import","tsx","src/workers/generation.worker.ts"],{stdio:"inherit",env:process.env});
 const completed=await eventually(async()=>{const b=await prisma.book.findUnique({where:{id:project.id}});return b?.status==="ready"?b:null},"Maze worker did not finish");
 assert.equal(completed.puzzleCount,10);
 const book=await prisma.book.findUniqueOrThrow({where:{id:project.id},include:{bookPuzzles:{include:{puzzle:true,puzzleVersion:true,solution:true},orderBy:{position:"asc"}}}});
 assert.equal(book.bookPuzzles.length,10);
 for(let i=0;i<10;i++){const slot=book.bookPuzzles[i];assert.equal(slot.puzzle.type,"maze");assert.deepEqual(validateMaze(slot.puzzleVersion.data,slot.solution.data),[]);const expected=generateMaze(engine.settings,null,acceptedSeed(engine.seed,i,slot.puzzleVersion.data.seed));assert.deepEqual(slot.puzzleVersion.data.cells,expected.data.cells);}
 await page.goto(origin+"/projects/"+project.id);
 await page.getByRole("img",{name:/Maze puzzle/}).first().waitFor();
 await page.getByRole("button",{name:"Solutions",exact:true}).click();
 await page.getByRole("img",{name:/Maze with solution/}).first().waitFor();
 await page.screenshot({path:path.join(shots,"p05-maze-solutions.png"),fullPage:true});
 const url="/api/projects/"+project.id;
 const first=book.bookPuzzles[0];
 const current=await api(url);
 const versions=url+"/puzzles/"+first.id+"/versions";
 const candidate=await api(versions,{method:"POST",data:{action:"prepare",revision:current.updatedAt}});
 assert.deepEqual(validateMaze(candidate.data,candidate.answer),[]);
 await api(versions,{method:"POST",data:{action:"accept",id:candidate.id,revision:current.updatedAt}});
 const after=await api(url);
 const order=book.bookPuzzles.map(x=>x.id).reverse();
 await api("/api/books/"+project.id+"/puzzles/reorder",{method:"PATCH",data:{order,revision:after.updatedAt}});
 const plan=await api(url+"/composer");assert.deepEqual(plan.plan.errors,[]);
 assert.equal(plan.plan.pages.length,21);
 const exportRow=await api("/api/exports/studio",{method:"POST",data:{bookId:project.id,revision:plan.plan.revision,token:plan.token,acknowledged:!!plan.plan.warnings.length,key:randomUUID()}},201);
 await eventually(async()=>{const v=await prisma.export.findUnique({where:{id:exportRow.id}});return v?.status==="completed"},"Maze PDF export did not finish");
 const bytes=await context.request.get(origin+"/api/exports/"+exportRow.id+"/download?file=interior");assert.equal(bytes.status(),200);assert.equal((await bytes.body()).subarray(0,5).toString(),"%PDF-");
 assert.deepEqual(errors,[]);
 console.log("PASS Phase 05: Maze Lab, book creation, worker, deterministic puzzles, version candidate, reorder, solution preview, measured export and PDF download");
}finally{
 if(worker&&worker.exitCode===null&&worker.signalCode===null){const exit=once(worker,"exit");worker.kill("SIGTERM");await Promise.race([exit,sleep(8000)]);if(worker.exitCode===null&&worker.signalCode===null){worker.kill("SIGKILL");await exit;}}
 await browser.close();await prisma.$disconnect();
}
