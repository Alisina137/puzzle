import {test} from "node:test";
import assert from "node:assert/strict";
import {classic,defaultPresentation,planSchema} from "../src/lib/composer-contract.ts";
import {compose,renderPlan} from "../src/modules/pdf/composer.ts";
import {generateWordSearch,normalizeEntries,preset,subSeed} from "../src/lib/engines/word-search.ts";
const words=normalizeEntries("ALPACA BISON DEER ELEPHANT FERRET FLAMINGO GIRAFFE HAWK JAGUAR LEOPARD MEERKAT MONKEY OTTER PANDA PIGEON RABBIT RAVEN RHINOCEROS SPARROW TURTLE".split(" ")).entries;
const slots=Array.from({length:10},(_,i)=>{
 const p=generateWordSearch({...preset("Hard"),count:20},words,subSeed(12,i));
 return {id:"s"+i,puzzleId:"p"+i,versionId:"v"+i,versionPuzzleId:"p"+i,number:i+1,data:p.data,answer:p.answer,valid:true,type:"wordsearch",difficulty:"Hard",qualityScore:100};
});
const book={title:"Animal Search",theme:"Animals",revision:"2026-12-31T00:00:00.000Z",count:10,status:"ready",rights:true,slots};
test("word-search book uses measured columns, clean metadata and one visual answer per page",async()=>{
 const plan=compose(book,classic);
 assert.deepEqual(plan.errors,[]);
 assert.equal(plan.pages.length,21);
 assert.equal(plan.pages[0].coverDesign.theme,"Animals");
 const puzzles=plan.pages.filter(p=>p.kind==="puzzles"),answers=plan.pages.filter(p=>p.kind==="answers");
 assert.equal(answers.length,10);
 for(const p of puzzles){const b=p.blocks[0];assert.equal(b.wordDesign.items.length,20);assert.equal(b.wordDesign.note,"Difficulty: Hard");assert.ok(b.wordDesign.items.every(i=>i.x>=b.box.x&&i.x<b.box.x+b.box.w&&i.y<b.gridY));}
 for(const p of answers){const b=p.blocks[0];assert.equal(p.blocks.length,1);assert.equal(b.paths.length,20);assert.equal(b.wordDesign.items.length,0);}
 const pdf=await renderPlan(plan);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.includes(Buffer.from("/FontFile2")));
});
test("cover, color, metrics and optional coordinates survive planning and rendering",async()=>{
 const presentation={...defaultPresentation,coverTitle:"Wildlife Challenge",subtitle:"A word search collection",theme:"Wildlife",style:"color",showDifficulty:false,showQuality:true,showCoordinates:true};
 assert.ok(planSchema.safeParse({...classic,presentation}).success);
 const plan=compose(book,{...classic,presentation,answers:"separate",density:1});
 assert.deepEqual(plan.errors,[]);
 assert.equal(plan.pages[0].coverDesign.title,"Wildlife Challenge");
 assert.equal(plan.pages[0].coverDesign.style,"color");
 assert.equal(plan.pages[1].blocks[0].wordDesign.note,"Quality: 100/100");
 assert.equal(plan.answerPages.length,10);
 assert.equal(plan.answerPages[0].blocks[0].wordDesign.items.length,20);
 assert.equal((await renderPlan(plan,true)).subarray(0,5).toString(),"%PDF-");
});
test("invalid presentation and unreadable layouts are rejected",()=>{
 assert.equal(planSchema.safeParse({...classic,presentation:{...defaultPresentation,style:"unknown"}}).success,false);
 assert.ok(compose(book,{...classic,size:"6x9",density:4,largePrint:true,body:16,cellText:16}).errors.length);
});
