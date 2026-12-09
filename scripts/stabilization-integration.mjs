import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import {setTimeout as sleep} from "node:timers/promises";
import {readFile,readdir,unlink,writeFile,mkdtemp,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {PrismaClient} from "@prisma/client";
import {validateWordSearch} from "../src/lib/book-integrity.ts";

// Fail closed. The destructive fixtures below must NEVER target a user's database.
const db=new URL(process.env.DATABASE_URL||"http://invalid/");
const redis=new URL(process.env.REDIS_URL||"http://invalid/");
const origin=process.env.NEXTAUTH_URL;
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
assert.equal(db.hostname,"127.0.0.1");
assert.equal(db.pathname,"/puzzle_stabilization");
assert.equal(db.username,"puzzle_test");
assert.equal(redis.hostname,"127.0.0.1");
assert.equal(redis.pathname,"/15");
assert.equal(origin,"http://127.0.0.1:3000");
assert.equal(process.env.STORAGE_PATH,"./storage-ci");
const prisma=new PrismaClient();
const scratch=await mkdtemp(path.join(tmpdir(),"puzzle-smoke-"));
let worker=null;

class Browser {
  constructor(){this.cookies=new Map();}
  async request(url,init={}){
    const headers=new Headers(init.headers||{});
    if(this.cookies.size)headers.set("cookie",[...this.cookies].map(([k,v])=>k+"="+v).join("; "));
    const response=await fetch(origin+url,{...init,headers,redirect:"manual",signal:AbortSignal.timeout(30000)});
    for(const line of response.headers.getSetCookie()){
      const [part]=line.split(";");
      const eq=part.indexOf("=");
      const name=part.slice(0,eq),value=part.slice(eq+1);
      if(value)this.cookies.set(name,value);else this.cookies.delete(name);
    }
    return response;
  }
  async json(url,method="GET",body){
    const r=await this.request(url,{method,...(body===undefined?{}:{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})});
    const data=await r.json().catch(()=>null);
    return {status:r.status,ok:r.ok,data};
  }
  async login(email,password){
    const csrf=await this.json("/api/auth/csrf");
    assert.equal(csrf.status,200);
    const result=await this.request("/api/auth/callback/credentials",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({email,password,csrfToken:csrf.data.csrfToken,callbackUrl:origin+"/dashboard",json:"true"})});
    assert.ok([200,302,303].includes(result.status),"credentials callback status "+result.status);
    const session=await this.json("/api/auth/session");
    assert.equal(session.data?.user?.email,email,"authenticated session expected");
    assert.ok(session.data.user.id);
  }
}
async function waitForWeb(){
  for(let i=0;i<60;i++){
    try{if((await fetch(origin+"/api/auth/session",{signal:AbortSignal.timeout(2000)})).ok)return;}catch{}
    await sleep(1000);
  }
  throw new Error("Web server did not become ready");
}
function startWorker(){
  assert.equal(worker,null);
  worker=spawn(process.execPath,["--import","tsx","src/workers/generation.worker.ts"],{stdio:"inherit",env:process.env});
}
async function stopWorker(){
  if(!worker)return;
  const child=worker;worker=null;
  if(child.exitCode!==null||child.signalCode!==null)return;
  const done=once(child,"exit");
  child.kill("SIGTERM");
  await Promise.race([done,sleep(8000)]);
  if(child.exitCode===null&&child.signalCode===null){child.kill("SIGKILL");await done;}
}
async function expectOk(client,url,method="GET",body){
  const r=await client.json(url,method,body);
  assert.ok(r.ok&&r.data?.success!==false,method+" "+url+" -> "+r.status+" "+JSON.stringify(r.data?.error||r.data?.message||""));
  return r.data;
}
async function waitForBook(client,id,count){
  for(let i=0;i<120;i++){
    const result=await expectOk(client,"/api/books/"+id);
    const book=result.data;
    if(book.status==="ready"){
      assert.equal(book.puzzleCount,count);
      assert.equal(book.bookPuzzles.length,count);
      for(const link of book.bookPuzzles)assert.deepEqual(validateWordSearch(link.puzzleVersion.data,link.solution?.data),[]);
      return book;
    }
    // A temporary failed state may be retried by the queue. Do not accept it as success.
    await sleep(1000);
  }
  throw new Error("Book did not reach validated ready state");
}
async function exportPDF(client,id,options,minPages,exact){
  const response=await client.request("/api/books/"+id+"/export",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(options)});
  assert.equal(response.status,200,"PDF export status: "+response.status+" "+(response.ok?"":await response.clone().text()));
  assert.match(response.headers.get("content-type")||"",/application\/pdf/);
  assert.equal(response.headers.get("x-export-history"),"saved");
  const data=Buffer.from(await response.arrayBuffer());
  assert.equal(data.subarray(0,5).toString(),"%PDF-");
  assert.ok(data.subarray(-1024).includes(Buffer.from("%%EOF")));
  const file=path.join(scratch,randomUUID()+".pdf");
  await writeFile(file,data);
  const info=spawnSync("pdfinfo",[file],{encoding:"utf8"});
  const pages=info.status===0?Number(info.stdout.match(/^Pages:\s+(\d+)/m)?.[1]):(data.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length;
  assert.ok(pages>=minPages,"Unexpected PDF page count "+pages);
  if(exact)assert.equal(pages,minPages);
  if(info.status===0){
    const size=info.stdout.match(/^Page size:\s+([\d.]+) x ([\d.]+)/m);
    assert.ok(size);
    assert.ok(Math.abs(Number(size[1])-(options.pageSize==="Letter"?612:595.28))<1);
    assert.ok(Math.abs(Number(size[2])-(options.pageSize==="Letter"?792:841.89))<1);
  }
  return data;
}
try{
  await waitForWeb();
  const a=new Browser(),b=new Browser(),anon=new Browser();
  assert.equal((await anon.json("/api/books")).status,401);
  assert.equal((await anon.request("/api/auth/register",{method:"POST",headers:{origin:"https://untrusted.test","content-type":"application/json"},body:"{}"})).status,403);
  assert.equal((await anon.json("/api/test","POST",{})).status,404);
  const oversized=new ReadableStream({start(c){c.enqueue(new Uint8Array(70*1024));c.close();}});
  assert.equal((await anon.request("/api/auth/callback/credentials",{method:"POST",body:oversized,duplex:"half",headers:{"content-type":"application/x-www-form-urlencoded"}})).status,413);
  console.log("PASS chunked authentication request size limit");
  assert.equal((await anon.json("/api/auth/register","POST",{email:"invalid",password:"x"})).status,400);
  const password="Disposable-test-password-2026";
  const emailA="a-"+randomUUID()+"@example.test",emailB="b-"+randomUUID()+"@example.test";
  for(const [client,email] of [[a,emailA],[b,emailB]]){
    assert.equal((await client.json("/api/auth/register","POST",{email,name:"Test User",password})).status,201);
    await client.login(email,password);
  }
  assert.equal((await a.json("/api/auth/register","POST",{email:emailA,password})).status,409);
  assert.equal((await expectOk(a,"/api/books")).data.length,0);
  assert.equal((await a.json("/api/themes/categories","POST",{name:"Forbidden"})).status,403);
  const input={title:"Stabilization Test",theme:"animals",puzzleCount:3,targetAudience:"Children",difficultyLevel:"Medium",generationSettings:{gridSize:12,wordsPerPuzzle:8,minWordLength:3,maxWordLength:8,directions:4,allowReverse:true,overlap:"medium",vocabularyLevel:"common"}};
  assert.equal((await a.json("/api/books","POST",{...input,puzzleCount:101})).status,400);
  const created=await expectOk(a,"/api/books","POST",input);
  const id=created.data.id,base="/api/books/"+id;
  assert.ok(id);
  // Requests made before the worker starts must share one deterministic queue job.
  await Promise.all([expectOk(a,base+"/generate","POST"),expectOk(a,base+"/generate","POST"),expectOk(a,base+"/generate","POST")]);
  assert.equal(await prisma.bookPuzzle.count({where:{bookId:id}}),0);
  assert.equal((await expectOk(b,"/api/books")).data.length,0);
  for(const suffix of ["","/quality","/recommendations","/preview","/puzzles","/progress"]){
    const denied=await b.json(base+suffix);
    assert.ok([401,403,404].includes(denied.status),"Cross-account read permitted: "+suffix);
  }
  for(const suffix of ["/quality","/fix-all","/generate"]){
    assert.ok([401,403,404].includes((await b.json(base+suffix,"POST",{})).status),"Cross-account write permitted");
  }
  assert.ok([401,403,404].includes((await b.json(base+"/export","POST",{})).status));
  console.log("PASS authentication, ownership, validation, and queue submission");
  startWorker();
  let book=await waitForBook(a,id,3);
  assert.equal(new Set(book.bookPuzzles.map(p=>p.position)).size,3);
  for(const link of book.bookPuzzles){assert.equal(link.puzzleVersion.data.grid.length,12);assert.equal(link.puzzleVersion.data.words.length,8);}
  await expectOk(a,base+"/generate","POST");
  assert.equal(await prisma.bookPuzzle.count({where:{bookId:id}}),3);
  const order=book.bookPuzzles.map(p=>p.id).reverse();
  assert.equal((await a.json(base+"/puzzles/reorder","PATCH",{order:[order[0],order[0],order[2]]})).status,400);
  await expectOk(a,base+"/puzzles/reorder","PATCH",{order});
  book=(await expectOk(a,base)).data;
  assert.deepEqual(book.bookPuzzles.map(p=>p.id),order);
  const old=book.bookPuzzles[0];
  const regenerated=await expectOk(a,base+"/puzzles/"+old.id+"/regenerate","POST");
  assert.equal(regenerated.data.bookPuzzle.id,old.id);
  assert.notEqual(regenerated.data.bookPuzzle.puzzle.id,old.puzzle.id);
  assert.ok(await prisma.puzzle.findUnique({where:{id:old.puzzle.id}}));
  assert.equal(await prisma.bookPuzzle.count({where:{bookId:id}}),3);
  const report=await expectOk(a,base+"/quality","POST");
  assert.equal(report.data.verifiedSolutions,3);
  assert.equal(report.data.validPuzzles,3);
  console.log("PASS generation, settings, deduplication, reorder, regeneration and quality");
  const outputs=[];
  outputs.push(await exportPDF(a,id,{pageSize:"A4",includeSolutions:false,solutionPlacement:"back"},4,true));
  outputs.push(await exportPDF(a,id,{pageSize:"Letter",includeSolutions:true,solutionPlacement:"after"},7,true));
  outputs.push(await exportPDF(a,id,{pageSize:"A4",includeSolutions:true,solutionPlacement:"back"},5,false));
  const history=(await expectOk(a,"/api/exports?bookId="+id)).data;
  assert.equal(history.length,3);
  const download=await a.request("/api/exports/"+history[0].id+"/download");
  assert.equal(download.status,200);
  const bytes=Buffer.from(await download.arrayBuffer());
  assert.ok(outputs.some(o=>o.equals(bytes)));
  const stored=await readdir(path.resolve("./storage-ci/exports"));
  const missing=stored.find(f=>f.endsWith("_"+history[0].id+".pdf"));
  assert.ok(missing);
  await unlink(path.resolve("./storage-ci/exports",missing));
  assert.equal((await a.request("/api/exports/"+history[0].id+"/download")).status,404);
  console.log("PASS repeat PDF exports, page size/count, history and missing local file");
  await stopWorker();
  // Only this ephemeral fixture is altered to simulate the existing legacy mismatch.
  await prisma.book.update({where:{id},data:{puzzleCount:4}});
  assert.equal((await a.json(base+"/export","POST",{})).status,409);
  const preflight=await expectOk(a,base+"/preflight","POST");
  assert.equal(preflight.data.passed,false);
  await expectOk(a,base+"/generate","POST");
  await Promise.all([expectOk(a,base+"/generate","POST"),expectOk(a,base+"/generate","POST")]);
  startWorker();
  book=await waitForBook(a,id,4);
  await prisma.book.update({where:{id},data:{puzzleCount:3}});
  assert.equal((await a.json(base+"/integrity","PATCH",{expected:3,actual:4,confirm:false})).status,400);
  await expectOk(a,base+"/integrity","PATCH",{expected:3,actual:4,confirm:true});
  book=await waitForBook(a,id,4);
  const target=book.bookPuzzles[0];
  await prisma.solution.delete({where:{bookPuzzleId:target.id}});
  assert.equal((await a.json(base+"/export","POST",{})).status,409);
  await expectOk(a,base+"/puzzles/"+target.id+"/regenerate","POST");
  book=await waitForBook(a,id,4);
  await expectOk(a,base+"/puzzles/"+book.bookPuzzles[3].id,"DELETE");
  book=await waitForBook(a,id,3);
  assert.deepEqual(book.bookPuzzles.map(p=>p.position),[0,1,2]);
  await exportPDF(a,id,{pageSize:"A4",includeSolutions:false,solutionPlacement:"back"},4,true);
  console.log("PASS isolated legacy repair, missing-solution rejection, worker restart and transactional deletion");
  // Force a real interrupted generation on the isolated database. A trigger
  // deliberately slows inserts so the worker can be killed after a committed puzzle.
  await stopWorker();
  const crash=(await expectOk(a,"/api/books","POST",{...input,title:"Interrupted generation test",puzzleCount:12})).data.id;
  await prisma.$executeRawUnsafe("CREATE FUNCTION ci_slow_puzzle() RETURNS trigger LANGUAGE plpgsql AS $ BEGIN PERFORM pg_sleep(0.35); RETURN NEW; END $");
  await prisma.$executeRawUnsafe("CREATE TRIGGER ci_slow_puzzle BEFORE INSERT ON book_puzzles FOR EACH ROW EXECUTE FUNCTION ci_slow_puzzle()");
  try{
    startWorker();
    let partial=0;
    for(let i=0;i<200;i++){
      partial=await prisma.bookPuzzle.count({where:{bookId:crash}});
      if(partial>0&&partial<12)break;
      await sleep(50);
    }
    assert.ok(partial>0&&partial<12,"Expected partial committed progress");
    const killed=worker;worker=null;
    const exit=once(killed,"exit");killed.kill("SIGKILL");await exit;
    const saved=await prisma.bookPuzzle.findMany({where:{bookId:crash},select:{id:true}});
    assert.ok(saved.length>0&&saved.length<12);
    await prisma.$executeRawUnsafe("DROP TRIGGER ci_slow_puzzle ON book_puzzles");
    startWorker();
    const recovered=await waitForBook(a,crash,12);
    assert.ok(saved.every(p=>recovered.bookPuzzles.some(link=>link.id===p.id)),"Committed links must survive recovery");
    assert.equal(new Set(recovered.bookPuzzles.map(p=>p.position)).size,12);
    console.log("PASS interrupted active worker recovery with committed records preserved");
  }finally{
    await prisma.$executeRawUnsafe("DROP TRIGGER IF EXISTS ci_slow_puzzle ON book_puzzles");
    await prisma.$executeRawUnsafe("DROP FUNCTION IF EXISTS ci_slow_puzzle()");
  }
  // Registration limits are global for the local workspace. Verify after functional tests.
  let limited=false;
  for(let i=0;i<12;i++){
    const result=await anon.json("/api/auth/register","POST",{email:"invalid",password:"x"});
    if(result.status===429){limited=true;break;}
    assert.equal(result.status,400);
  }
  assert.ok(limited,"Expected rate limit response");
  console.log("PASS registration throttling");
  console.log("STABILIZATION HTTP/WORKER/PDF SMOKE PASSED");
}finally{
  await stopWorker();
  await prisma.$disconnect();
  await rm(scratch,{recursive:true,force:true});
}
