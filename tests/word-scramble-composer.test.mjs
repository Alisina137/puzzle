import {test} from "node:test";
import assert from "node:assert/strict";
import {generateScramble,scramblePreset} from "../src/lib/engines/word-scramble.ts";
import {normalizeEntries,subSeed} from "../src/lib/engines/word-search.ts";
import {compose,renderPlan} from "../src/modules/pdf/composer.ts";
import {classic,presets} from "../src/lib/composer-contract.ts";
const pool=normalizeEntries(["MONKEY","RABBIT","DOLPHIN","BUTTERFLY","COBRA","TIGER","GIRAFFE","ELEPHANT","ZEBRA","PARROT","OTTER","BISON","CAMEL","MOOSE","HORSE","WHALE","FALCON","PANDA","TURTLE","OCTOPUS","BADGER","LANDSCAPE","ADVENTURE","GARDEN","FLOWERS","SUNFLOWER","SATELLITE","TELESCOPE","MICROSCOPE","NOTEBOOK","CHOCOLATE","CREATURE","PYRAMID","DISCOVERY","WILDERNESS","MOUNTAIN","SCIENCE","OBSERVATION","HORIZON","HOSPITAL","AIRPLANE","BICYCLE","QUESTION","SOLUTION","EXPLORATION","HAPPINESS","EXCITEMENT","BUTTERCUP","CAMOUFLAGE","SPACESHIP","TOMORROW","YESTERDAY"]).entries;
function book(count=20,difficulty="Easy"){const slots=Array.from({length:count},(_,i)=>{const v=generateScramble(scramblePreset(difficulty),pool,subSeed(42,i));return {id:"s"+i,puzzleId:"p"+i,versionId:"v"+i,versionPuzzleId:"p"+i,number:i+1,data:v.data,answer:v.answer,valid:true,type:"wordscramble",qualityScore:100};});return {title:"Word Scramble printable activity book",revision:"2026-12-09T00:00:00.000Z",count,status:"ready",rights:true,slots};}
test("verified Word Scramble workbook with PDF answers and embedded font",async()=>{
 const b=book(),plan=compose(b,{...classic,answers:"back"});
 assert.deepEqual(plan.errors,[]);assert.equal(plan.pages.length,41);
 assert.ok(plan.pages.flatMap(p=>p.blocks).every(b=>b.scramble?.rows.length===6&&b.scramble.rowHeight>=16));
 const pdf=await renderPlan(plan);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.includes(Buffer.from("/FontFile2")));
});
test("Word Scramble 6x9 print interior is measured, valid and embedded",async()=>{
 const plan=compose(book(20),{...classic,size:"6x9",purpose:"print",gutter:18});assert.deepEqual(plan.errors,[]);
 const bytes=await renderPlan(plan);assert.ok(bytes.subarray(0,5).equals(Buffer.from("%PDF-")));assert.ok(bytes.includes(Buffer.from("/FontFile2")));assert.equal(plan.width,432);assert.equal(plan.height,648);
});
test("Word Scramble worksheet two-per-page and separate solution file",async()=>{
 const b=book(4),plan=compose(b,{...presets.compact,size:"Letter",answers:"separate"});
 assert.deepEqual(plan.errors,[]);assert.equal(plan.pages.length,3);assert.equal(plan.answerPages.length,2);
 const answer=await renderPlan(plan,true);assert.equal(answer.subarray(0,5).toString(),"%PDF-");
});
test("tampered answer, missing rights or duplicate puzzle blocks export",()=>{
 const b=book(3);const wrong=structuredClone(b);wrong.slots[0].answer.words[0].word="WRONG";assert.ok(compose(wrong,classic).errors.some(e=>e.includes("invalid")));
 const denied={...b,rights:false};assert.ok(compose(denied,classic).errors.some(e=>e.includes("rights")));
 const dup=structuredClone(b);dup.slots[1].data=dup.slots[0].data;assert.ok(compose(dup,classic).errors.some(e=>e.includes("duplicate")));
});
