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
import {mixedTypes,mixedLabels,readMixed,mixedIntegrity,mixedSlot} from "../src/lib/mixed-book.ts";
import {validatePuzzleContent} from "../src/lib/book-integrity.ts";

assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
const prisma=new PrismaClient(),origin="http://127.0.0.1:3000";
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const browser=await chromium.launch(),context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await context.newPage();
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const shots=process.env.STUDIO_SCREENSHOTS;await mkdir(shots,{recursive:true});let worker;
async function api(url,options={},status=200){const r=await context.request.fetch(origin+url,options);assert.equal(r.status(),status,url+" "+(r.ok()?"":(await r.text()).slice(0,400)));return r.json()}
async function until(fn,message,limit=120000){const start=Date.now();while(Date.now()-start<limit){const found=await fn();if(found)return found;await sleep(250)}throw Error(message)}
try{
 await api("/api/projects",{method:"POST",data:{}},401);
 const email="mixed-"+randomUUID()+"@example.test",password="Disposable-mixed-password",owner=await prisma.user.create({data:{email,name:"Mixed book tester",password:await bcrypt.hash(password,10)}});
 await page.goto(origin+"/login");await page.locator("#login-email").fill(email);await page.locator("#login-password").fill(password);await page.getByRole("button",{name:"Sign In",exact:true}).click();await page.waitForURL(u=>u.pathname==="/dashboard");
 worker=spawn(process.execPath,["--import","tsx","src/workers/generation.worker.ts"],{stdio:"inherit",env:process.env});

 const sections=mixedTypes.map(type=>({type,count:1,difficulty:"Easy"})),mix={order:"interleaved",sections,seed:77191};
 const input={title:"All ten mixed engines",theme:"animals",targetAudience:"Adults",difficultyLevel:"Medium",puzzleCount:10,productType:"book",layout:{pageSize:"A4",solutionPlacement:"back"},mix};
 await api("/api/projects",{method:"POST",data:{key:randomUUID(),input:{...input,puzzleCount:11}}},400);
 await page.goto(origin+"/projects");await page.getByRole("link",{name:"New mixed book"}).click();await page.waitForURL(u=>u.pathname==="/projects/mixed");
 await page.getByLabel("Project title").fill("Mixed worksheet UI");
 await page.getByLabel("Product type").selectOption("worksheet");
 await page.getByLabel("Count 1").fill("1");await page.getByLabel("Count 2").fill("1");
 await page.getByLabel("Engine 2").selectOption("odd-one-out");
 await page.getByRole("button",{name:"Save mixed draft"}).click();await page.waitForURL(u=>u.pathname.startsWith("/projects/project-"));
 await page.getByRole("heading",{name:"Mixed book recipe"}).waitFor();
 await page.screenshot({path:path.join(shots,"p13-mixed-draft.png"),fullPage:true});
 const project=await api("/api/projects",{method:"POST",data:{key:randomUUID(),input}},201),url="/api/projects/"+project.id;
 await api("/api/books/"+project.id+"/generate",{method:"POST"});
 await until(async()=>{const b=await prisma.book.findUnique({where:{id:project.id}});if(b?.status==="failed")throw Error("Mixed worker failed");return b?.status==="ready"?b:null},"Mixed worker timed out",180000);
 const load=()=>prisma.book.findUniqueOrThrow({where:{id:project.id},include:{bookPuzzles:{include:{puzzle:true,puzzleVersion:true,solution:true},orderBy:{position:"asc"}}}});
 const book=await load(),frozen=readMixed(book.generationSettings._studio.engine);
 assert.equal(book.bookPuzzles.length,10);assert.deepEqual(book.bookPuzzles.map(p=>p.puzzleVersion.data.engine),mixedTypes);
 assert.equal(mixedIntegrity(frozen,book.bookPuzzles.map(p=>p.puzzleVersion.data)),0);
 for(const p of book.bookPuzzles)assert.deepEqual(validatePuzzleContent(p.puzzleVersion.data,p.solution.data),[]);
 await page.goto(origin+"/projects/"+project.id);await page.getByRole("heading",{name:"Mixed book recipe"}).waitFor();
 await page.getByRole("button",{name:"Solutions",exact:true}).click();await page.getByLabel("Word Search solution").waitFor();await page.getByLabel("Odd One Out solution").waitFor();
 await page.screenshot({path:path.join(shots,"p13-mixed-solutions.png"),fullPage:true});
 await api("/api/books/"+project.id+"/puzzles/reorder",{method:"PATCH",data:{order:book.bookPuzzles.map(p=>p.id).reverse(),revision:book.updatedAt.toISOString()}});
 const reordered=await load();assert.deepEqual(reordered.bookPuzzles.map(p=>p.puzzleVersion.data.engine),[...mixedTypes].reverse());
 const first=reordered.bookPuzzles[0],versions=url+"/puzzles/"+first.id+"/versions",revision=reordered.updatedAt.toISOString();
 const candidate=await api(versions,{method:"POST",data:{action:"prepare",revision}});
 assert.equal(candidate.data.engine,first.puzzleVersion.data.engine);assert.equal(mixedSlot(candidate.data),mixedSlot(first.puzzleVersion.data));assert.deepEqual(validatePuzzleContent(candidate.data,candidate.answer),[]);
 await api(versions,{method:"POST",data:{action:"accept",id:candidate.id,revision}});
 const updated=await load();assert.equal(mixedIntegrity(frozen,updated.bookPuzzles.map(p=>p.puzzleVersion.data)),0);
 const measured=await api(url+"/composer");assert.deepEqual(measured.plan.errors,[]);assert.equal(measured.plan.pages.length,21);
 assert.deepEqual(measured.plan.pages.filter(p=>p.kind==="puzzles").flatMap(p=>p.blocks.map(b=>b.label)),[...mixedTypes].reverse().map((type,i)=>"Puzzle "+(i+1)+" - "+mixedLabels[type]));
 const exported=await api("/api/exports/studio",{method:"POST",data:{bookId:project.id,revision:measured.plan.revision,token:measured.token,acknowledged:!!measured.plan.warnings.length,key:randomUUID()}},201);
 await until(async()=>{const row=await prisma.export.findUnique({where:{id:exported.id}});return row?.status==="completed"},"Mixed PDF export did not complete");
 const pdf=await context.request.get(origin+"/api/exports/"+exported.id+"/download?file=interior");assert.equal(pdf.status(),200);assert.equal((await pdf.body()).subarray(0,5).toString(),"%PDF-");
 await page.setViewportSize({width:390,height:844});await page.goto(origin+"/projects/mixed");
 await page.getByRole("heading",{name:"Create mixed puzzle book"}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
 await page.screenshot({path:path.join(shots,"p13-mixed-phone.png"),fullPage:true});
 // Phase 14 acceptance: exercise the quality repair path on this isolated fixture only.
 const qualityUrl="/api/books/"+project.id+"/quality",recUrl="/api/books/"+project.id+"/recommendations";
 const validReport=await api(qualityUrl);assert.equal(validReport.data.validPuzzles,10);assert.equal(validReport.data.details.length,10);assert.equal(validReport.data.difficultyConsistency,100);
 await api("/api/books/"+project.id+"/export",{method:"POST",data:{}},409);
 const anonymous=await browser.newContext();try{assert.equal((await anonymous.request.get(origin+qualityUrl)).status(),401);assert.equal((await anonymous.request.get(origin+recUrl)).status(),401);}finally{await anonymous.close();}
 const victim=(await load()).bookPuzzles.find(p=>p.puzzleVersion.data.engine==="odd-one-out");
 assert.ok(victim);
 await prisma.solution.update({where:{bookPuzzleId:victim.id},data:{isValid:false}});
 const invalid=await api(qualityUrl);assert.equal(invalid.data.validPuzzles,9);assert.ok(invalid.data.details.some(d=>d.puzzleId===victim.puzzleId&&d.status==="error"));
 const badPlan=await api(url+"/composer");assert.ok(badPlan.plan.errors.length>0);
 const recs=await api(recUrl),again=await api(recUrl),repair=recs.data.recommendations.find(r=>r.puzzleId===victim.puzzleId&&r.type==="regenerate");
 assert.ok(repair);assert.ok(again.data.recommendations.some(r=>r.id===repair.id));
 const wrong=await api(recUrl+"/"+repair.id+"/apply",{method:"POST",data:{puzzleId:"not-the-recommended-puzzle"}});assert.equal(wrong.success,false);
 await page.goto(origin+"/books/"+project.id+"/quality");await page.getByRole("heading",{name:"Quality Dashboard"}).waitFor();
 await page.getByText(repair.title,{exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Quality dashboard mobile overflow");
 await page.screenshot({path:path.join(shots,"p14-quality-repair-phone.png"),fullPage:true});
 const repaired=await api(recUrl+"/"+repair.id+"/apply",{method:"POST",data:{puzzleId:victim.puzzleId}});assert.equal(repaired.success,true);
 const afterRepair=await api(qualityUrl);assert.equal(afterRepair.data.validPuzzles,10);assert.equal(afterRepair.data.verifiedSolutions,10);
 const saved=(await load()).bookPuzzles.find(p=>p.id===victim.id);assert.notEqual(saved.puzzleId,victim.puzzleId);assert.equal(mixedSlot(saved.puzzleVersion.data),mixedSlot(victim.puzzleVersion.data));
 const history=await api(url+"/puzzles/"+victim.id+"/versions");assert.ok(history.history.some(v=>v.id===victim.puzzleVersionId));
 const stale=await api(recUrl+"/"+repair.id+"/apply",{method:"POST",data:{puzzleId:victim.puzzleId}});assert.equal(stale.success,false);
 console.log("PASS Phase 14 quality acceptance: live details, stable IDs, owner authentication, invalid-export block, mobile quality UI, repair and retained version");
 assert.deepEqual(errors,[]);console.log("PASS Phase 13 mixed engines, exact allocation, reorder, regeneration, PDF and mobile width");
}finally{
 if(worker&&worker.exitCode===null&&worker.signalCode===null){const exit=once(worker,"exit");worker.kill("SIGTERM");await Promise.race([exit,sleep(8000)]);if(worker.exitCode===null&&worker.signalCode===null){worker.kill("SIGKILL");await exit;}}
 await browser.close();await prisma.$disconnect();
}
