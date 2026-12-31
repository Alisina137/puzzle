// Real browser checks on an explicitly isolated database; never use live Neon.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
import {PrismaClient} from "@prisma/client";
import bcrypt from "bcryptjs";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
assert.ok(["postgresql://puzzle_test:local_ci_password@127.0.0.1:5432/puzzle_stabilization","postgresql://puzzle_test@127.0.0.1:55439/puzzle_phase20","postgresql://puzzle_test@127.0.0.1:55439/puzzle_phase21"].includes(process.env.DATABASE_URL),"Refusing non-isolated database");
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const db=new PrismaClient(),tag="p21-"+randomUUID(),email=tag+"@example.test",password="isolated-browser-password",origin="http://127.0.0.1:3000";
let browser;
try{
 await db.user.create({data:{id:tag,email,password:await bcrypt.hash(password,10)}});
 browser=await chromium.launch(process.env.PUZZLE_CHROMIUM_PATH?{executablePath:process.env.PUZZLE_CHROMIUM_PATH}:{});
 const context=await browser.newContext({viewport:{width:1280,height:900}}),page=await context.newPage();page.setDefaultTimeout(120000);page.setDefaultNavigationTimeout(120000);
 const csrf=await context.request.get(origin+"/api/auth/csrf",{timeout:120000}),token=(await csrf.json()).csrfToken;
 const auth=await context.request.post(origin+"/api/auth/callback/credentials",{form:{csrfToken:token,email,password,callbackUrl:origin+"/generators",json:"true"},headers:{origin},maxRedirects:0,timeout:120000});
 assert.equal(auth.status(),200);
 await page.goto(origin+"/generators");
 await page.getByLabel("Search",{exact:true}).fill("no matching engine xyz");
 await page.getByRole("heading",{name:"No matching puzzle types"}).waitFor();
 await page.getByRole("button",{name:"Clear filters"}).click();
 await page.getByLabel("Category").selectOption("Visual");
 assert.equal(await page.locator("article").count(),2);
 await page.getByLabel("Category").selectOption("");
 for(const slug of ["word-search","maze","word-scramble","crossword","secret-code","sudoku","kakuro","nonogram","mirror-drawing","odd-one-out"]){
  await page.goto(origin+"/generators/"+slug);
  await page.getByRole("region",{name:"Lab guidance"}).waitFor();
  const reset=page.getByRole("button",{name:"Reset lab"});await reset.click();
  await page.getByRole("button",{name:"Cancel",exact:true}).click();assert.equal(await reset.evaluate(e=>e===document.activeElement),true);
  await reset.click();await page.getByRole("button",{name:"Confirm reset"}).click();
  await page.getByRole("button",{name:"Reset lab"}).waitFor();
  assert.equal(await page.locator("h1").evaluate(e=>e===document.activeElement),true);
 }
 await context.close();console.log("Phase 21 browser: catalog filtering and confirmed reset across ten labs passed.");
}finally{await browser?.close();await db.user.deleteMany({where:{id:tag,email}}).catch(()=>{});await db.$disconnect();}
