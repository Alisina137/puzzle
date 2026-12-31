// UI acceptance with synthetic API responses; database is isolated for login only.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
import {PrismaClient} from "@prisma/client";
import bcrypt from "bcryptjs";
import {defaultCover,wrapDimensions} from "../src/lib/cover-contract.ts";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
assert.ok(["postgresql://puzzle_test:local_ci_password@127.0.0.1:5432/puzzle_stabilization","postgresql://puzzle_test@127.0.0.1:55439/puzzle_phase22"].includes(process.env.DATABASE_URL??""));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const db=new PrismaClient(),tag="p22-ui-"+randomUUID(),email=tag+"@example.test",password="isolated-browser-password",origin="http://127.0.0.1:3000";
const facts={audience:"Adults",difficulty:"Medium",theme:"animals",type:"word-search",count:24,specification:"10 × 10",solutions:false,largePrint:false,verified:true};
const source={id:"studio-"+"a".repeat(48),title:"Verified print",width:432,height:648,pageCount:24,purpose:"print",pages:Array.from({length:24},(_,i)=>({number:i+1,kind:"puzzles"})),available:true,current:true,printEligible:true,marketingEligible:true,reason:null,sha256:"b".repeat(64)};
let browser;
try{
 await db.user.create({data:{id:tag,email,password:await bcrypt.hash(password,10)}});
 browser=await chromium.launch(process.env.PUZZLE_CHROMIUM_PATH?{executablePath:process.env.PUZZLE_CHROMIUM_PATH}:{});
 const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();
 const csrf=await context.request.get(origin+"/api/auth/csrf"),token=(await csrf.json()).csrfToken;
 const auth=await context.request.post(origin+"/api/auth/callback/credentials",{form:{csrfToken:token,email,password,callbackUrl:origin+"/dashboard",json:"true"},headers:{origin},maxRedirects:0});
 assert.equal(auth.status(),200);
 await page.route("**/api/projects/p22-synthetic/cover",r=>r.fulfill({json:{revision:"2026-01-01T00:00:00.000Z",spec:defaultCover("Synthetic cover"),history:[],facts,variations:[],visualTypes:[],availableSamples:[],width:432,height:648,editable:true,projectStatus:"ready",rasterAvailable:true,assets:[],interiors:[]}}));
 await page.route("**/api/projects/p22-synthetic/cover-inventory?**",r=>{
  const q=new URL(r.request().url()).searchParams;
  const items=q.get("kind")==="sources"?[source,{...source,id:"studio-"+"c".repeat(48),title:"Stale print",current:false,printEligible:false,marketingEligible:false,reason:"Interior changed; export a new verified interior"}]:[{id:"cover-11111111-1111-1111-1111-111111111111",kind:"wrap",name:"wrap.pdf",bytes:1234,sha256:"d".repeat(64),available:true,createdAt:"2026-01-01T00:00:00Z",revision:"2026-01-01T00:00:00Z",interiorHash:source.sha256}];
  return r.fulfill({json:{items,total:items.length,page:1,pageSize:20,pages:1}});
 });
 await page.goto(origin+"/projects/p22-synthetic/cover");
 await page.getByRole("button",{name:"Print wrap",exact:true}).click();
 const select=page.getByLabel("Interior export");await select.waitFor();
 assert.equal(await select.locator("option").filter({hasText:"Stale print"}).evaluate(e=>e.disabled),true);
 await select.selectOption(source.id);
 await page.getByText("PDF file integrity verified",{exact:false}).waitFor();
 const dims=wrapDimensions(432,648,24,"white");
 await page.getByLabel("Calculator width (in)").fill(String(dims.width/72));
 await page.getByLabel("Calculator height (in)").fill(String(dims.height/72));
 await page.getByLabel("I checked the calculator",{exact:false}).check();
 await page.getByText("Calculator dimensions match.",{exact:true}).waitFor();
 assert.equal(await page.getByRole("button",{name:"Export print wrap PDF"}).isEnabled(),true);
 await page.getByRole("button",{name:"Marketing ZIP",exact:true}).click();
 await page.getByLabel("Interior export").selectOption(source.id);
 for(const n of [1,2,3])await page.getByLabel("Page "+n,{exact:true}).check();
 assert.equal(await page.getByRole("button",{name:"Export marketing ZIP"}).isEnabled(),true);
 await page.route("**/api/exports/cover-11111111-1111-1111-1111-111111111111",r=>r.fulfill({json:{
  id:"cover-11111111-1111-1111-1111-111111111111",bookId:"p22-synthetic",status:"completed",title:"Synthetic cover",createdAt:"2026-01-01T00:00:00Z",coverAsset:true,legacy:false,files:[],
  artifact:{kind:"wrap",name:"wrap.pdf",bytes:1234,sha256:"d".repeat(64),available:true,revision:"2026-01-01T00:00:00Z",interiorHash:source.sha256}
 }}));
 await page.getByRole("link",{name:"Details",exact:true}).click();
 await page.getByRole("heading",{name:"Retained cover artifact"}).waitFor();
 assert.equal(await page.getByRole("link",{name:"Download verified file"}).count(),1);
 await context.close();console.log("Phase 22 browser: print dimensions, confirmation and marketing readiness passed.");
}finally{await browser?.close();await db.user.deleteMany({where:{id:tag,email}}).catch(()=>{});await db.$disconnect();}
