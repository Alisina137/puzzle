import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {randomUUID} from "node:crypto";
import {setTimeout as sleep} from "node:timers/promises";
import {mkdir,readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import path from "node:path";
import bcrypt from "bcryptjs";
import {PrismaClient} from "@prisma/client";
import {validateWordSearch} from "../src/lib/book-integrity.ts";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");assert.equal(process.env.DATABASE_URL,"postgresql://puzzle_test:local_ci_password@127.0.0.1:5432/puzzle_stabilization");assert.equal(process.env.REDIS_URL,"redis://127.0.0.1:6379/15");
const origin="http://127.0.0.1:3000",prisma=new PrismaClient();
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href),browser=await chromium.launch();
const context=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),page=await context.newPage();
const shots=process.env.STUDIO_SCREENSHOTS;await mkdir(shots,{recursive:true});
let worker;const errors=[];page.on("pageerror",e=>errors.push(e.message));
async function shot(name){await page.screenshot({path:path.join(shots,"p02-"+name+".png"),fullPage:true})}
async function api(url,options={},expected=200,ctx=context){const r=await ctx.request.fetch(origin+url,options);const data=await r.json().catch(()=>null);assert.equal(r.status(),expected,url+" "+JSON.stringify(data?.error||""));return data;}
async function waitFor(test,message,ms=90000){const start=Date.now();while(Date.now()-start<ms){if(await test())return;await sleep(150)}throw Error(message);}
async function login(p,email,password){await p.goto(origin+"/login");await p.locator("#login-email").fill(email);await p.locator("#login-password").fill(password);await p.getByRole("button",{name:"Sign In",exact:true}).click();await p.waitForURL(url=>url.pathname==="/dashboard",{timeout:30000})}
const patch=(url,data,expected=200)=>api(url,{method:"PATCH",data},expected);
const post=(url,data,expected=200)=>api(url,{method:"POST",data},expected);
const getBook=async id=>(await api("/api/books/"+id)).data;
try{
 const password="Disposable-project-browser-password",email="p02-"+randomUUID()+"@example.test";
 await prisma.user.create({data:{email,password:await bcrypt.hash(password,10),name:"Project creator"}});
 await api("/api/projects",{},401);await api("/api/jobs",{},401);
 await login(page,email,password);
 await page.goto(origin+"/projects");
 await page.getByText("Create your first project",{exact:true}).waitFor();
 await page.getByRole("main").getByRole("link",{name:"New book",exact:true}).first().click();await page.getByRole("heading",{name:"Create book",exact:true}).waitFor();
 await page.getByRole("button",{name:"Continue",exact:true}).click();await page.getByRole("alert").filter({hasText:"Enter a title"}).waitFor();
 await page.getByLabel("Project title").fill("Phase 02 acceptance");
 await page.getByRole("button",{name:"Continue",exact:true}).click();await page.getByLabel("Puzzle count").fill("10");await page.getByLabel("Theme",{exact:true}).selectOption("animals");await page.getByLabel("Difficulty",{exact:true}).selectOption("Medium");
 await page.reload();await page.getByLabel("Puzzle count").waitFor();assert.equal(await page.getByLabel("Puzzle count").inputValue(),"10");
 await page.getByRole("button",{name:"Continue",exact:true}).click();await page.getByLabel("Paper size").selectOption("Letter");await page.getByRole("button",{name:"Continue",exact:true}).click();await shot("01-wizard-review");
 await page.getByRole("button",{name:"Save draft",exact:true}).click();await page.waitForURL(url=>/^\/projects\/project-/.test(url.pathname));
 const id=new URL(page.url()).pathname.split("/").at(-1),url="/api/projects/"+id,base="/api/books/"+id;
 let book=await getBook(id);assert.equal(book.status,"draft");assert.equal(book.bookPuzzles.length,0);
 const draft=await api(url);
 assert.equal(draft.generationSettings._studio.layout.pageSize,"Letter");
 await page.getByRole("button",{name:"Start generation",exact:true}).click();
 await waitFor(async()=>{const b=await getBook(id);return b.status==="pending"},"Draft not queued");
 const originalJob=(await api(url)).generationJobs[0].id;
 const repeated=await Promise.all([post(base+"/generate"),post(base+"/generate")]);assert.equal(repeated[0].data.jobId,repeated[1].data.jobId);assert.equal(repeated[0].data.jobId,originalJob);
 assert.equal(await prisma.generationJob.count({where:{bookId:id}}),1);
 await page.goto(origin+"/jobs/"+originalJob);await page.getByRole("heading",{name:/^queued$/i}).waitFor();
 await shot("02-queued-job");
 page.once("dialog",d=>d.accept());await page.getByRole("button",{name:"Cancel generation"}).click();
 await waitFor(async()=> (await api("/api/jobs/"+originalJob)).status==="canceled","Queued cancel failed");
 assert.equal((await getBook(id)).status,"canceled");
 const retry=await post("/api/jobs/"+originalJob,{action:"retry"});const retry2=await post("/api/jobs/"+originalJob,{action:"retry"});assert.equal(retry.jobId,retry2.jobId);assert.notEqual(retry.jobId,originalJob);
 worker=spawn(process.execPath,["--import","tsx","src/workers/generation.worker.ts"],{stdio:"inherit",env:process.env});
 await waitFor(async()=> (await getBook(id)).status==="ready","Ten-puzzle generation failed",180000);
 book=await getBook(id);assert.equal(book.bookPuzzles.length,10);const originalIds=book.bookPuzzles.map(x=>x.id);for(const p of book.bookPuzzles)assert.deepEqual(validateWordSearch(p.puzzleVersion.data,p.solution?.data),[]);
 assert.equal((await api("/api/jobs/"+retry.jobId)).status,"completed");
 const jobs=await api("/api/jobs?tab=history");assert.ok(jobs.items.some(x=>x.id===retry.jobId&&x.generatedCount===10));assert.ok((await api("/api/jobs/"+retry.jobId))._count.attempts>=10);
 // The editor must show a real loading state while its single authorized
 // snapshot is held, then render the actual project after it is released.
 let releaseEditor,startedEditor;const editorGate=new Promise(r=>releaseEditor=r),editorStarted=new Promise(r=>startedEditor=r);
 const editorMatch="**/api/projects/"+id+"/editor";
 const holdEditor=async route=>{startedEditor();await editorGate;try{await route.continue();}catch{}};
 await page.route(editorMatch,holdEditor);
 try{
  await page.goto(origin+"/projects/"+id,{waitUntil:"domcontentloaded"});
  await editorStarted;
  await page.getByRole("status").filter({hasText:"Loading project details"}).waitFor();
  releaseEditor();await page.getByRole("heading",{name:"Phase 02 acceptance",exact:true}).waitFor();
 }finally{releaseEditor();await page.unroute(editorMatch,holdEditor);}
 // Selection and zoom persist, and a quality issue opens its exact slot.
 await page.getByRole("button",{name:"Next puzzle",exact:true}).click();
 await page.getByLabel("Zoom").selectOption("125");await page.reload();
 await page.getByLabel("Zoom").waitFor();assert.equal(await page.getByLabel("Zoom").inputValue(),"125");
 assert.equal(await page.getByRole("button",{name:/Puzzle 2/}).getAttribute("aria-pressed"),"true");
 await page.route(editorMatch,route=>route.fulfill({status:503,json:{error:"Could not load the project. Please retry."}}),{times:1});
 await page.reload();
 await page.getByRole("alert").filter({hasText:"Could not load the project"}).waitFor();
 await page.getByRole("button",{name:"Retry",exact:true}).click();
 await page.getByRole("heading",{name:"Phase 02 acceptance",exact:true}).waitFor();

 await page.getByRole("button",{name:"Quality",exact:true}).click();
 const qualityMatch="**/api/books/"+id+"/quality";
 await page.route(qualityMatch,async route=>{
  const response=await route.fetch(),body=await response.json();
  body.data.details=body.data.details.map(d=>d.puzzleId===book.bookPuzzles[1].puzzle.id?{...d,status:"warning",issues:["Browser fixture issue"]}:d);
  await route.fulfill({response,json:body});
 });
 try{
  // Force a fresh quality read after installing the fixture.
  await page.getByRole("button",{name:"Run validation"}).click();
  await page.getByText("Browser fixture issue",{exact:true}).waitFor();
  await page.getByRole("link",{name:"Open puzzle 2",exact:true}).click();
  await page.getByRole("heading",{name:"Puzzle 2",exact:true}).waitFor();
 }finally{await page.unroute(qualityMatch);}
 // A rejected revision never changes the stored order.
 const editMatch="**/api/projects/"+id+"/edit";
 await page.route(editMatch,route=>route.fulfill({status:409,json:{error:"Project changed. Reload before saving.",code:"REVISION_CONFLICT"}}),{times:1});
 await page.getByRole("button",{name:"Move puzzle 1 down",exact:true}).click();
 await page.getByText("This project changed in another session",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Review latest version"}).click();
 await page.getByRole("button",{name:"Discard my changes and load latest"}).click();
 assert.deepEqual((await getBook(id)).bookPuzzles.map(s=>s.id),originalIds);

 await shot("03-editor");await page.getByRole("button",{name:"Move puzzle 1 down",exact:true}).click();
 await waitFor(async()=> (await getBook(id)).bookPuzzles[1].id===originalIds[0],"Reorder did not persist");
 await page.getByRole("button",{name:"Undo",exact:true}).click();await waitFor(async()=> (await getBook(id)).bookPuzzles[0].id===originalIds[0],"Undo did not restore order");await page.getByRole("button",{name:"Redo",exact:true}).click();await waitFor(async()=> (await getBook(id)).bookPuzzles[1].id===originalIds[0],"Redo did not restore order");
 book=await getBook(id);assert.deepEqual(book.bookPuzzles.map(p=>p.displayNumber),Array.from({length:10},(_,i)=>i+1));
 const stale=book.updatedAt;
 await patch(url,{action:"save",revision:stale,title:"Phase 02 revised"});
 await patch(url,{action:"save",revision:stale,title:"Stale overwrite"},409);
 book=await getBook(id);assert.equal(book.title,"Phase 02 revised");
 const first=book.bookPuzzles[0],versionsUrl=url+"/puzzles/"+first.id+"/versions",oldVersion=first.puzzleVersion.id;
 await post(versionsUrl,{action:"prepare",revision:stale},409);assert.equal((await getBook(id)).bookPuzzles[0].puzzleVersion.id,oldVersion);
 const candidate=await post(versionsUrl,{action:"prepare",revision:book.updatedAt});
 assert.equal((await getBook(id)).bookPuzzles[0].puzzleVersion.id,oldVersion);
 assert.deepEqual(validateWordSearch(candidate.data,candidate.answer),[]);
 await page.reload();await page.getByText("Replacement preview — not yet applied",{exact:true}).waitFor();await shot("04-candidate");
 page.once("dialog",d=>d.accept());await page.getByRole("button",{name:"Accept replacement",exact:true}).click();
 await waitFor(async()=> (await getBook(id)).bookPuzzles[0].puzzleVersion.id===candidate.versionId,"Accept version did not persist");
 book=await getBook(id);assert.deepEqual(validateWordSearch(book.bookPuzzles[0].puzzleVersion.data,book.bookPuzzles[0].solution?.data),[]);
 const history=await api(versionsUrl);assert.ok(history.history.some(v=>v.id===oldVersion&&v.restorable));
 await post(versionsUrl,{action:"restore",id:oldVersion,revision:book.updatedAt});
 book=await getBook(id);assert.equal(book.bookPuzzles[0].puzzleVersion.id,oldVersion);assert.deepEqual(validateWordSearch(book.bookPuzzles[0].puzzleVersion.data,book.bookPuzzles[0].solution?.data),[]);
 await page.goto(origin+"/projects/"+id+"?tab=solutions");await page.getByRole("button",{name:"Show Solutions"}).click();await shot("05-solutions");
 await page.reload();await page.getByRole("button",{name:"Layout",exact:true}).click();await page.getByLabel("Solution placement").selectOption("after");await page.getByRole("status").filter({hasText:"Project saved."}).waitFor();await waitFor(async()=> (await getBook(id)).generationSettings._studio.layout.solutionPlacement==="after","Layout not saved");
 await page.getByRole("button",{name:"Quality",exact:true}).click();await page.getByRole("button",{name:"Run validation"}).click();await page.getByText("Verified solutions",{exact:true}).waitFor();
 await page.getByRole("button",{name:"Export",exact:true}).click();const downloadPromise=page.waitForEvent("download",{timeout:60000});await page.getByRole("button",{name:"Download PDF",exact:true}).click();const dl=await downloadPromise;const pdf=await readFile(await dl.path());assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok((pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length>=21);
 const source=await getBook(id);const duplicateKey=randomUUID();const copy=await patch(url,{action:"duplicate",revision:source.updatedAt,key:duplicateKey});const repeatedCopy=await patch(url,{action:"duplicate",revision:source.updatedAt,key:duplicateKey});assert.equal(copy.id,repeatedCopy.id);const copied=await getBook(copy.id);assert.equal(copied.status,"draft");assert.equal(copied.bookPuzzles.length,source.bookPuzzles.length);for(let i=0;i<copied.bookPuzzles.length;i++){const c=copied.bookPuzzles[i],o=source.bookPuzzles[i];assert.notEqual(c.id,o.id);assert.notEqual(c.puzzleVersion.id,o.puzzleVersion.id);assert.deepEqual(c.puzzleVersion.data.grid,o.puzzleVersion.data.grid);assert.deepEqual(c.solution.data,o.solution.data);}assert.deepEqual((await getBook(id)).bookPuzzles.map(p=>p.id),source.bookPuzzles.map(p=>p.id));
 await patch(url,{action:"delete",revision:source.updatedAt,confirmation:source.title},409);
 await patch(url,{action:"archive",revision:source.updatedAt});
 const archived=await getBook(id);assert.equal(archived.status,"archived");assert.equal(archived.bookPuzzles.length,10);await post(base+"/generate",{},503);await patch(url,{action:"delete",revision:archived.updatedAt,confirmation:source.title},409);
 await page.goto(origin+"/projects?tab=archived");await page.getByText(source.title,{exact:true}).waitFor();await shot("06-archive");
 await patch(url,{action:"restore",revision:archived.updatedAt});assert.equal((await getBook(id)).status,"ready");
 const editUrl=url+"/edit";let edited=await getBook(id);await patch(editUrl,{revision:edited.updatedAt,add:1});await patch(editUrl,{revision:edited.updatedAt,add:1},409);edited=await getBook(id);assert.equal(edited.puzzleCount,11);assert.equal(edited.bookPuzzles.length,10);await post(base+"/generate");await waitFor(async()=> (await getBook(id)).status==="ready","New slot generation failed",180000);edited=await getBook(id);assert.equal(edited.bookPuzzles.length,11);const last=edited.bookPuzzles.at(-1);await patch(editUrl,{revision:edited.updatedAt,remove:[last.id,"foreign-slot"]},409);assert.equal((await getBook(id)).bookPuzzles.length,11);await patch(editUrl,{revision:edited.updatedAt,remove:[last.id]});edited=await getBook(id);assert.equal(edited.bookPuzzles.length,10);assert.equal(edited.puzzleCount,10);assert.deepEqual(edited.bookPuzzles.map(x=>x.id),source.bookPuzzles.map(x=>x.id));
 const freshCopy=await getBook(copy.id);const bulkUrl="/api/projects/bulk";await patch(bulkUrl,{action:"archive",items:[{id,revision:edited.updatedAt},{id:copy.id,revision:stale}]},409);assert.equal((await getBook(id)).status,"ready");assert.equal((await getBook(copy.id)).status,"draft");await patch(bulkUrl,{action:"archive",items:[{id,revision:edited.updatedAt},{id:copy.id,revision:freshCopy.updatedAt}]});const archiveSource=await getBook(id),archiveCopy=await getBook(copy.id);assert.equal(archiveSource.status,"archived");assert.equal(archiveCopy.status,"archived");await patch(bulkUrl,{action:"restore",items:[{id,revision:archiveSource.updatedAt},{id:copy.id,revision:archiveCopy.updatedAt}]});assert.equal((await getBook(id)).status,"ready");assert.equal((await getBook(copy.id)).status,"draft");
 await page.goto(origin+"/projects");await page.getByLabel("Type",{exact:true}).selectOption("book");await page.getByText("Phase 02 revised",{exact:true}).waitFor();await page.getByLabel("Type",{exact:true}).selectOption("worksheet");await page.getByText("No matching projects",{exact:true}).waitFor();
 const copyUrl="/api/projects/"+copy.id;await patch(copyUrl,{action:"archive",revision:(await getBook(copy.id)).updatedAt});const archivedCopy=await getBook(copy.id);await patch(copyUrl,{action:"delete",revision:archivedCopy.updatedAt,confirmation:"wrong"},409);await patch(copyUrl,{action:"delete",revision:archivedCopy.updatedAt,confirmation:archivedCopy.title});await api(copyUrl,{},404);
 const input={title:"Idempotency test",theme:"animals",puzzleCount:30,productType:"book",targetAudience:"Adults",difficultyLevel:"Medium",layout:{pageSize:"A4",solutionPlacement:"back"}},key=randomUUID();
 const [a,b]=await Promise.all([post("/api/projects",{key,input},201),post("/api/projects",{key,input},201)]);assert.equal(a.id,b.id);await post("/api/projects",{key,input:{...input,title:"Different"}},409);await post("/api/projects",{key:randomUUID(),input:{...input,productType:"worksheet",puzzleCount:11}},400);
 const active=await post("/api/books/"+a.id+"/generate");await waitFor(async()=>{const n=await prisma.bookPuzzle.count({where:{bookId:a.id}});return n>0&&n<30},"Active cancellation window missed");
 const cancelResult=await post("/api/jobs/"+active.data.jobId,{action:"cancel"});assert.equal(cancelResult.status,"canceled");const partial=await getBook(a.id);assert.equal(partial.status,"canceled");await sleep(1000);assert.deepEqual((await getBook(a.id)).bookPuzzles.map(p=>p.id),partial.bookPuzzles.map(p=>p.id));
 await page.setViewportSize({width:390,height:844});await page.goto(origin+"/projects/"+id+"?tab=puzzles");await page.getByRole("heading",{name:"Phase 02 revised",exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Editor overflows on phone");await shot("07-phone-editor");
 const other=await browser.newContext(),otherPage=await other.newPage(),email2="p02-other-"+randomUUID()+"@example.test";await prisma.user.create({data:{email:email2,password:await bcrypt.hash(password,10),name:"Foreign creator"}});await login(otherPage,email2,password);
 await api(url,{},404,other);await api("/api/jobs/"+retry.jobId,{},404,other);await api(versionsUrl,{},404,other);await api(url+"/edit",{method:"PATCH",data:{revision:source.updatedAt,add:1}},404,other);await api("/api/projects/bulk",{method:"PATCH",data:{action:"archive",items:[{id,revision:source.updatedAt}]}},404,other);await api(url,{method:"PATCH",data:{action:"archive",revision:source.updatedAt}},404,other);await other.close();
 assert.deepEqual(errors,[]);console.log("PASS Phase 02 browser acceptance: wizard reload/draft, idempotent jobs, queued and active cancellation, ten valid puzzles, reorder, optimistic conflicts, candidate/accept/restore, layout, quality, PDF, duplicate, archive/restore, deletion guard, idempotent create, autosave, undo/redo, slot add/remove, atomic bulk archive/restore, type filter and foreign access");
}catch(e){try{await shot("failure");console.log("Project failure path:",new URL(page.url()).pathname);console.log("Alerts:",(await page.getByRole("alert").allTextContents()).map(s=>s.slice(0,200)));}catch{}throw e}finally{if(worker&&worker.exitCode===null&&worker.signalCode===null){const exited=once(worker,"exit");worker.kill("SIGTERM");await Promise.race([exited,sleep(8000)]);if(worker.exitCode===null&&worker.signalCode===null){worker.kill("SIGKILL");await exited;}}await browser.close();await prisma.$disconnect();}
