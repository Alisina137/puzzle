// Browser-only accessibility/reflow checks on disposable test data.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {pathToFileURL} from "node:url";
import {PrismaClient} from "@prisma/client";
import bcrypt from "bcryptjs";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
assert.ok(["postgresql://puzzle_test:local_ci_password@127.0.0.1:5432/puzzle_stabilization","postgresql://puzzle_test@127.0.0.1:55439/puzzle_phase23"].includes(process.env.DATABASE_URL??""),"Refusing non-isolated database");
assert.ok(process.env.AXE_SCRIPT,"Set AXE_SCRIPT to the pinned axe-core script");
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const db=new PrismaClient(),tag="p23-"+randomUUID(),email=tag+"@example.test",password="isolated-browser-password",origin="http://127.0.0.1:3000";
const routes=["/dashboard","/projects","/projects/new","/generators","/generators/word-search","/library","/templates","/production","/exports","/jobs","/settings","/help"];
let browser;
try{
 await db.user.create({data:{id:tag,email,password:await bcrypt.hash(password,10)}});
 browser=await chromium.launch(process.env.PUZZLE_CHROMIUM_PATH?{executablePath:process.env.PUZZLE_CHROMIUM_PATH}:{});
 const context=await browser.newContext(),page=await context.newPage();
 const csrf=await context.request.get(origin+"/api/auth/csrf"),token=(await csrf.json()).csrfToken;
 const auth=await context.request.post(origin+"/api/auth/callback/credentials",{form:{csrfToken:token,email,password,callbackUrl:origin+"/dashboard",json:"true"},headers:{origin},maxRedirects:0});
 assert.equal(auth.status(),200);
 for(const width of [320,390,900,1440]){
  await page.setViewportSize({width,height:900});
  for(const route of routes){
   await page.goto(origin+route,{waitUntil:"domcontentloaded"});
   await page.locator("main h1").first().waitFor();
   assert.equal(new URL(page.url()).pathname,route,"Unexpected redirect");
   const bounds=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:innerWidth}));
   assert.ok(bounds.scroll<=bounds.viewport+1,`${route} overflows at ${width}px: ${JSON.stringify(bounds)}`);
   if([320,1440].includes(width)&&["/dashboard","/projects/new","/generators","/library","/production","/settings"].includes(route)){
    await page.addScriptTag({path:process.env.AXE_SCRIPT});
    const violations=await page.evaluate(async()=> {
     const axe=globalThis.axe;
     return (await axe.run(document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}})).violations.map(v=>({id:v.id,impact:v.impact}));
    });
    assert.deepEqual(violations,[],`${route} accessibility at ${width}px`);
   }
  }
 }
 await page.setViewportSize({width:320,height:800});await page.goto(origin+"/dashboard");
 const menu=page.getByRole("button",{name:"Open navigation"});await menu.click();
 const drawer=page.getByRole("dialog",{name:"Workspace navigation"});await drawer.waitFor();
 await page.keyboard.press("Escape");await drawer.waitFor({state:"hidden"});
 await page.waitForFunction(()=>document.activeElement?.getAttribute("aria-label")==="Open navigation");
 await menu.click();await drawer.getByRole("link",{name:"Content Library"}).focus();await page.keyboard.press("Enter");
 await page.waitForURL("**/library");await page.waitForFunction(()=>document.activeElement?.id==="main-content");
 await page.emulateMedia({reducedMotion:"reduce"});
 const motion=await page.evaluate(()=>{
  const el=document.createElement("span");el.className="studio-spinner";document.querySelector(".studio-shell").appendChild(el);
  const value=getComputedStyle(el).animationName;el.remove();return value;
 });
 assert.equal(motion,"none");
 await context.setOffline(true);await page.getByText(/You are offline. Previously loaded/).waitFor();
 assert.ok(await page.locator("main h1").count());await context.setOffline(false);
 await page.getByText(/You are offline. Previously loaded/).waitFor({state:"hidden"});
 await page.setViewportSize({width:640,height:900});await page.goto(origin+"/projects/new");
 await page.addStyleTag({content:"html { zoom: 2; }"});
 const zoom=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,viewport:innerWidth}));
 assert.ok(zoom.scroll<=zoom.viewport+1,"200% zoom overflow");
 const publicContext=await browser.newContext({viewport:{width:320,height:800}}),publicPage=await publicContext.newPage();
 await publicPage.goto(origin+"/login");await publicPage.keyboard.press("Tab");
 assert.equal(await publicPage.evaluate(()=>document.activeElement?.textContent?.trim()),"Skip to content");
 await publicPage.keyboard.press("Enter");await publicPage.waitForFunction(()=>document.activeElement?.id==="main-content");
 await publicContext.close();await context.close();
 console.log("Phase 23: 48 responsive routes, 12 axe scans, keyboard focus, reduced motion, offline restore and 200% reflow passed.");
}finally{await browser?.close();await db.user.deleteMany({where:{id:tag,email}}).catch(()=>{});await db.$disconnect();}
