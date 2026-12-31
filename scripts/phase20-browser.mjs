// Browser acceptance against an isolated database only.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
import {PrismaClient} from "@prisma/client";
import bcrypt from "bcryptjs";
import {resourcePrefix} from "../src/lib/engines/resource-contract.ts";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
assert.ok(["postgresql://puzzle_test:local_ci_password@127.0.0.1:5432/puzzle_stabilization","postgresql://puzzle_test@127.0.0.1:55439/puzzle_phase20"].includes(process.env.DATABASE_URL));
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const db=new PrismaClient(),tag="p20-browser-"+randomUUID(),email=tag+"@example.test",password="isolated-browser-password";
const origin="http://127.0.0.1:3000",rid=i=>tag+"-r-"+String(i).padStart(2,"0");
let browser,page;
try{
 await db.user.create({data:{id:tag,email,password:await bcrypt.hash(password,10)}});
 const input={kind:"word-lists",name:"",description:"Test",category:"Test",tags:[],locale:"en",rights:{kind:"own",note:"Synthetic fixture",attested:true},words:["APPLE"],strip:false,listIds:[]};
 await db.customWordList.createMany({data:Array.from({length:45},(_,i)=>({id:rid(i),userId:tag,name:"Word list",words:["APPLE"],description:resourcePrefix+JSON.stringify({input:{...input,name:"List "+String(i).padStart(2,"0")},root:rid(i),revision:1,archived:false,date:"2026-01-01T00:00:00.000Z"})}))});
 const recipe=tag+"-recipe";await db.productionRecipe.create({data:{id:recipe,userId:tag,name:"Recipe",config:{variants:[]}}});
 await db.productionBatch.createMany({data:Array.from({length:45},(_,i)=>({id:tag+"-batch-"+i,userId:tag,recipeId:recipe,name:"Batch "+String(i).padStart(2,"0"),requestHash:"test",config:{},status:"completed",updatedAt:new Date(1767225600000-i*1000)}))});
 const book=tag+"-book";await db.book.create({data:{id:book,userId:tag,title:"Browser book",theme:"animals",puzzleCount:0,status:"ready"}});
 await db.export.createMany({data:Array.from({length:45},(_,i)=>({id:tag+"-export-"+i,userId:tag,bookId:book,format:"studio-pdf",status:"completed",createdAt:new Date(1767225600000-i*1000),options:{studio:1,plan:{title:"Export "+String(i).padStart(2,"0"),revision:"2026-01-01T00:00:00.000Z",pages:[]},files:[{kind:"interior",bytes:100}]}}))});
 browser=await chromium.launch(process.env.PUZZLE_CHROMIUM_PATH?{executablePath:process.env.PUZZLE_CHROMIUM_PATH}:{});
 const noJs=await browser.newContext({javaScriptEnabled:false});const before=await noJs.newPage();
 await before.goto(origin+"/login");assert.equal(await before.locator("form").getAttribute("method"),"post");
 assert.equal(await before.locator("#login-email").isDisabled(),true);await noJs.close();
 const context=await browser.newContext({viewport:{width:1440,height:900}});page=await context.newPage();
 page.on("pageerror",e=>console.error("Browser error",e.message));
 page.on("console",m=>{if(m.type()==="error")console.error("Console error",m.text().slice(0,250))});
 // Authenticate through the real CSRF-protected endpoint; browser checks below
 // focus on paginated workspace behavior rather than re-testing the login form.
 const csrf=await context.request.get(origin+"/api/auth/csrf"),token=(await csrf.json()).csrfToken;
 const auth=await context.request.post(origin+"/api/auth/callback/credentials",{form:{csrfToken:token,email,password,callbackUrl:origin+"/dashboard",json:"true"},headers:{origin},maxRedirects:0});
 assert.equal(auth.status(),200);assert.equal(new URL((await auth.json()).url).pathname,"/dashboard");
 const text=async t=>page.getByText(t,{exact:false}).first().waitFor();
 await page.goto(origin+"/library?tab=word-lists");await text("List 00");
 await page.getByRole("button",{name:"Next",exact:true}).click();await text("List 20");
 await page.getByRole("button",{name:"Next",exact:true}).click();await text("List 44");
 await page.getByLabel("Search",{exact:true}).fill("List 44");await text("List 44");
 await page.goto(origin+"/generators/word-search");await page.getByLabel("Word source",{exact:true}).selectOption("resource");
 await page.getByLabel("Find saved resources").fill("List 44");await page.getByLabel("Resource",{exact:true}).selectOption(rid(44));
 await page.getByLabel("Find saved resources").fill("List 00");assert.equal(await page.getByLabel("Resource",{exact:true}).inputValue(),rid(44));
 await page.goto(origin+"/exports");await text("Export 00");await page.getByRole("button",{name:"Next",exact:true}).click();await text("Export 20");
 await page.getByLabel("Search project").fill("Export 44");await text("Export 44");
 await page.goto(origin+"/production");await text("Batch 00");await page.getByRole("button",{name:"Next",exact:true}).click();await text("Batch 20");
 await page.getByLabel("Search production").fill("Batch 44");await text("Batch 44");
 await page.goto(origin+"/production/bundles/new");await page.getByLabel("Search source books").fill("Browser book");await page.getByRole("checkbox").first().waitFor();
 console.log("Phase 20 browser: library, resource selection, exports, production and bundle source paging passed.");
}catch(e){
 if(page)console.error("Page diagnostic",new URL(page.url()).pathname,(await page.locator("body").innerText().catch(()=>"")).slice(0,800));
 throw e;
}finally{
 await browser?.close();
 await db.user.deleteMany({where:{id:tag,email}}).catch(()=>{});
 await db.$disconnect();
}
