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
import {classic} from "../src/lib/composer-contract.ts";
import {wrapDimensions} from "../src/lib/cover-contract.ts";
import {sameInterior} from "../src/modules/export/interior-identity.ts";
import {pngSize,jpegSize,sha} from "../src/modules/export/marketing-render.ts";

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
 // Phase 15: cover settings and exports on disposable generated books.
 const coverUrl=url+"/cover",details=await api(coverUrl);assert.equal(details.facts.verified,true);assert.equal(details.facts.count,10);assert.equal(details.facts.specification,"10 types");assert.ok(details.visualTypes.length>=3);
 const beforeContent=(await load()).bookPuzzles.map(p=>p.puzzleVersionId);
 await page.goto(origin+"/projects/"+project.id);await page.getByRole("link",{name:"Cover",exact:true}).click();await page.getByRole("heading",{name:"Cover and marketing"}).waitFor();await page.getByRole("button",{name:"Validate and preview"}).click();await page.getByAltText("Actual rendered cover preview").waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"Cover phone width overflow");await page.screenshot({path:path.join(shots,"p15-smart-cover-phone.png"),fullPage:true});
 // Regression: exercise actual UI actions rather than only calling export APIs.
 await page.getByRole("button",{name:"Change palette variation",exact:true}).click();
 await page.getByText("Unsaved design changes",{exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Save cover",exact:true}).isEnabled(),true);
 assert.equal(await page.getByRole("button",{name:"Export front PDF",exact:true}).isEnabled(),true);
 await page.getByRole("button",{name:"Export front PDF",exact:true}).click();
 await page.getByText("Verified file saved to cover downloads.",{exact:true}).waitFor({timeout:65000});
 const afterVariation=await api(coverUrl);
 assert.notEqual(afterVariation.spec.design.variant,details.spec.design.variant);
 assert.ok(afterVariation.assets.some(a=>a.name==="front.pdf"&&a.available));
 await page.getByRole("button",{name:"Back cover",exact:true}).click();
 await page.getByRole("button",{name:"Validate and preview",exact:true}).click();
 await page.getByAltText("Actual rendered cover preview").waitFor();
 await page.getByRole("button",{name:"Export back PDF",exact:true}).click();
 await page.getByText("Verified file saved to cover downloads.",{exact:true}).waitFor({timeout:65000});
 await page.getByRole("button",{name:"Digital front",exact:true}).click();
 await page.getByRole("button",{name:"Export PNG",exact:true}).click();
 await page.getByText("Verified file saved to cover downloads.",{exact:true}).waitFor({timeout:65000});
 await page.getByRole("button",{name:"Export JPEG",exact:true}).click();
 await page.getByText("Verified file saved to cover downloads.",{exact:true}).waitFor({timeout:65000});
 await page.getByRole("button",{name:"Marketing ZIP",exact:true}).click();
 await page.getByText("Select a completed interior and 3–5 puzzle pages.",{exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Export marketing ZIP",exact:true}).isDisabled(),true);
 await page.getByRole("button",{name:"Digital front",exact:true}).click();
 console.log("PASS cover interaction regression: variation, save-on-export, actual front/back/PNG/JPEG actions and marketing prerequisites");

 const image=await api(coverUrl,{method:"POST",data:{action:"preview",spec:details.spec}}),png=Buffer.from(image.previewPng,"base64");assert.equal(Math.max(...Object.values(pngSize(png))),1200);
 await page.getByLabel("Reference file (optional)").setInputFiles({name:"own-cover.png",mimeType:"image/png",buffer:png});await page.getByText("own-cover.png",{exact:true}).waitFor();await page.getByRole("button",{name:"Validate and preview"}).click();await page.getByAltText("Actual rendered cover preview").waitFor();await page.getByRole("button",{name:"Save cover",exact:true}).click();await page.getByText("Cover recipe saved.",{exact:true}).waitFor();const refSaved=await api(coverUrl);assert.equal(refSaved.spec.design.mode,"reference");assert.ok(refSaved.history.length>=1);
 await page.setViewportSize({width:1440,height:900});await page.screenshot({path:path.join(shots,"p15-reference-cover.png"),fullPage:true});
 const art=await api("/api/library/cover-artwork",{method:"POST",data:{name:"Owned sample",rights:"original",note:"Isolated generated reference artwork",attested:true,png:png.toString("base64")}},201);
 await api("/api/library/cover-artwork",{method:"POST",data:{name:"Rejected",rights:"licensed",note:"No rights",attested:false,png:png.toString("base64")}},400);
 const smart={...refSaved.spec,design:{...details.spec.design,artworkId:art.id,series:"CI Collection"}},sv=await api(coverUrl,{method:"PATCH",data:{revision:refSaved.revision,spec:smart}});
 const series=await api("/api/library/cover-series",{method:"POST",data:{name:"CI Collection",design:smart.design}},201);assert.ok((await api("/api/library/cover-series")).some(s=>s.id===series.id));
 const front=await api(coverUrl,{method:"POST",data:{action:"export",revision:sv.revision,kind:"digital",output:"pdf"}},201),frontRes=await context.request.get(origin+coverUrl+"/"+front.id);assert.equal(frontRes.status(),200);assert.equal((await frontRes.body()).subarray(0,5).toString(),"%PDF-");
 const jpg=await api(coverUrl,{method:"POST",data:{action:"export",revision:sv.revision,kind:"digital",output:"jpeg"}},201),jpgRes=await context.request.get(origin+coverUrl+"/"+jpg.id);assert.equal(jpgRes.status(),200);assert.equal(Math.max(...Object.values(jpegSize(await jpgRes.body()))),1800);
 const back=await api(coverUrl,{method:"POST",data:{action:"export",revision:sv.revision,kind:"back",output:"pdf"}},201);assert.equal((await context.request.get(origin+coverUrl+"/"+back.id)).status(),200);
 assert.deepEqual((await load()).bookPuzzles.map(p=>p.puzzleVersionId),beforeContent);
 // Cross-owner access denied for both saved cover and private asset.
 const otherEmail="cover-other-"+randomUUID()+"@example.test";await prisma.user.create({data:{email:otherEmail,name:"Other",password:await bcrypt.hash(password,10)}});const other=await browser.newContext();try{const op=await other.newPage();await op.goto(origin+"/login");await op.locator("#login-email").fill(otherEmail);await op.locator("#login-password").fill(password);await op.getByRole("button",{name:"Sign In",exact:true}).click();await op.waitForURL(u=>u.pathname==="/dashboard");assert.equal((await other.request.get(origin+coverUrl)).status(),404);assert.equal((await other.request.get(origin+coverUrl+"/"+front.id)).status(),404);assert.deepEqual(await (await other.request.get(origin+"/api/library/cover-artwork")).json(),[]);}finally{await other.close();}
 // 12 real puzzles + 12 answer pages produce an even 24-page print interior.
 const printInput={...input,title:"Print cover acceptance",puzzleCount:12,targetAudience:"PuzzleEnthusiasts",mix:{...mix,sections:sections.map((s,i)=>({...s,count:i<2?2:1}))},composer:{...classic,size:"8.5x11",purpose:"print",front:false}};
 const printProject=await api("/api/projects",{method:"POST",data:{key:randomUUID(),input:printInput}},201),pu="/api/projects/"+printProject.id,pc=pu+"/cover";
 await api("/api/books/"+printProject.id+"/generate",{method:"POST"});await until(async()=>{const b=await prisma.book.findUnique({where:{id:printProject.id}});if(b?.status==="failed")throw Error("Print fixture generation failed");return b?.status==="ready"},"Print fixture generation timeout",180000);
 const mp=await api(pu+"/composer");assert.deepEqual(mp.plan.errors,[]);assert.equal(mp.plan.pages.length,24);
 const out=await api("/api/exports/studio",{method:"POST",data:{bookId:printProject.id,revision:mp.plan.revision,token:mp.token,acknowledged:!!mp.plan.warnings.length,key:randomUUID()}},201);
 await until(async()=>{const e=await prisma.export.findUnique({where:{id:out.id}});return e?.status==="completed"},"Print fixture export timeout");
 const original=await context.request.get(origin+"/api/exports/"+out.id+"/download?file=interior"),originalHash=sha(await original.body()),cd=await api(pc);
 const dims=wrapDimensions(mp.plan.width,mp.plan.height,24,"white"),profile={profile:"kdp-paperback-bw-v1",paper:"white",interiorId:out.id,calculatorConfirmed:true,calculatorWidth:dims.width/72,calculatorHeight:dims.height/72};
 const cv=await api(pc,{method:"PATCH",data:{revision:cd.revision,spec:{...cd.spec,blurb:"A verified mixed collection."}}});
 const beforeCoverSnapshot=(await prisma.export.findUniqueOrThrow({where:{id:out.id}})).options.plan;
 const afterCoverPlan=await api(pu+"/composer");
 assert.notEqual(afterCoverPlan.plan.revision,mp.plan.revision,"Cover save should create a project revision");
 assert.ok(sameInterior(beforeCoverSnapshot,afterCoverPlan.plan),"Cover-only edits must preserve measured interior identity");

 await api(pc,{method:"POST",data:{action:"export",revision:cv.revision,kind:"wrap",profile:{...profile,calculatorWidth:profile.calculatorWidth+1}}},422);
 const wrap=await api(pc,{method:"POST",data:{action:"export",revision:cv.revision,kind:"wrap",profile}},201),wrapRes=await context.request.get(origin+pc+"/"+wrap.id);assert.equal(wrapRes.status(),200);const wrapPdf=(await wrapRes.body()).toString("latin1");assert.ok(wrapPdf.includes("/FontFile2"));assert.ok(wrapPdf.includes("/MediaBox"));
 const pageNumbers=mp.plan.pages.map((p,i)=>p.kind==="puzzles"?i+1:0).filter(Boolean).slice(0,3);
 const zip=await api(pc,{method:"POST",data:{action:"export",revision:cv.revision,kind:"marketing",marketing:{interiorId:out.id,pages:pageNumbers,longEdge:1200,watermark:true,format:"jpeg",mockups:["standing","flat-lay","open-book","collage"]}}},201),zipRes=await context.request.get(origin+pc+"/"+zip.id);assert.equal(zipRes.status(),200);const zipBytes=await zipRes.body();assert.equal(zipBytes.readUInt32LE(),0x04034b50);assert.equal(zipBytes.readUInt16LE(zipBytes.length-12),9);assert.ok(zipBytes.includes(Buffer.from("manifest.json")));
 assert.equal(sha(await (await context.request.get(origin+"/api/exports/"+out.id+"/download?file=interior")).body()),originalHash);
 const current=await api(pu+"/composer"),changed=await api(pu+"/composer",{method:"PATCH",data:{revision:current.plan.revision,layout:{...current.plan.layout,front:true}}});await api(pc,{method:"POST",data:{action:"export",revision:changed.revision,kind:"wrap",profile}},409);assert.equal((await context.request.get(origin+pc+"/"+wrap.id)).status(),200);
 const latest=await api(pu+"/composer"),newLayout={...latest.plan.layout,front:false,size:"8x10"},changeTrim=await api(pu+"/composer",{method:"PATCH",data:{revision:latest.plan.revision,layout:newLayout}}),replan=await api(pu+"/composer");assert.deepEqual(replan.plan.errors,[]);assert.equal(replan.plan.revision,changeTrim.revision);assert.equal(replan.plan.pages.length,24);
 const newInterior=await api("/api/exports/studio",{method:"POST",data:{bookId:printProject.id,revision:replan.plan.revision,token:replan.token,acknowledged:!!replan.plan.warnings.length,key:randomUUID()}},201);
 await until(async()=>{const e=await prisma.export.findUnique({where:{id:newInterior.id}});return e?.status==="completed"},"New print export timed out");
 const latestCover=await api(pc),newDims=wrapDimensions(replan.plan.width,replan.plan.height,replan.plan.pages.length,"white"),newProfile={...profile,interiorId:newInterior.id,calculatorWidth:newDims.width/72,calculatorHeight:newDims.height/72};
 const nextWrap=await api(pc,{method:"POST",data:{action:"export",revision:latestCover.revision,kind:"wrap",profile:newProfile}},201);assert.notEqual(nextWrap.id,wrap.id);const nextResponse=await context.request.get(origin+pc+"/"+nextWrap.id);assert.equal(nextResponse.status(),200);const nextBytes=await nextResponse.body();assert.notEqual(sha(nextBytes),sha(Buffer.from(wrapPdf,"latin1")));const wrapMediaBox=nextBytes.toString("latin1").match(/\/MediaBox\s*\[0\s+0\s+([\d.]+)\s+([\d.]+)\]/);assert.ok(wrapMediaBox);assert.ok(Math.abs(Number(wrapMediaBox[1])-newDims.width)<.01);assert.ok(Math.abs(Number(wrapMediaBox[2])-newDims.height)<.01);assert.equal(sha(await (await context.request.get(origin+pc+"/"+wrap.id)).body()),sha(Buffer.from(wrapPdf,"latin1")));
 console.log("PASS A17: stale cover rejected, new measured print trim and re-export verified, old wrap unchanged");
 console.log("PASS Phase 15 cover acceptance: smart and reference UI, real PDF and JPEG, saved history and series, artwork ownership, unchanged interior, actual print wrap, marketing ZIP, stale wrap block");
 assert.deepEqual(errors,[]);console.log("PASS Phase 13 mixed engines, exact allocation, reorder, regeneration, PDF and mobile width");
}finally{
 if(worker&&worker.exitCode===null&&worker.signalCode===null){const exit=once(worker,"exit");worker.kill("SIGTERM");await Promise.race([exit,sleep(8000)]);if(worker.exitCode===null&&worker.signalCode===null){worker.kill("SIGKILL");await exit;}}
 await browser.close();await prisma.$disconnect();
}
