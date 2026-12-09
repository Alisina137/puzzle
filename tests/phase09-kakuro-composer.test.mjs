import {test} from "node:test";
import assert from "node:assert/strict";
import {generateKakuro} from "../src/lib/engines/kakuro.ts";
import {subSeed} from "../src/lib/engines/word-search.ts";
import {compose,renderPlan} from "../src/modules/pdf/composer.ts";
import {classic} from "../src/lib/composer-contract.ts";
function book(size=7,count=20,difficulty="Medium"){
 const slots=Array.from({length:count},(_,i)=>{const result=generateKakuro({size,difficulty,symmetric:true},null,subSeed(90071,i));return {id:"s"+i,puzzleId:"p"+i,versionId:"v"+i,versionPuzzleId:"p"+i,number:i+1,data:result.data,answer:result.answer,valid:true,type:"kakuro",qualityScore:100};});
 return {title:"Verified Kakuro activity book",revision:"2026-12-09T00:00:00.000Z",count,status:"ready",rights:true,slots};
}
test("20 Kakuro 7x7 puzzle and answer pages produce vector PDF with embedded font",async()=>{
 const p=compose(book(7),classic);assert.deepEqual(p.errors,[]);assert.equal(p.pages.length,41);assert.ok(p.pages.flatMap(page=>page.blocks).every(b=>b.kakuro?.size===7));const pdf=await renderPlan(p);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.includes(Buffer.from("/FontFile2")));
});
test("9x9 Kakuro 6x9 print trim, diagonal clues and independent answer pages",async()=>{
 const p=compose(book(9,24,"Hard"),{...classic,size:"6x9",purpose:"print",gutter:18,answers:"separate"});assert.deepEqual(p.errors,[]);assert.equal(p.width,432);assert.equal(p.height,648);assert.equal(p.answerPages.length,24);assert.ok(p.pages.flatMap(page=>page.blocks).every(b=>b.kakuro.cells.flat().some(c=>c.kind==="block"&&c.right!==undefined)));const pdf=await renderPlan(p);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");const solutions=await renderPlan(p,true);assert.ok(solutions.includes(Buffer.from("/FontFile2")));
});
test("Kakuro 5x5 starter book with individual verified answers fits A4",()=>{
 const p=compose(book(5,4,"Easy"),{...classic,answers:"after"});assert.deepEqual(p.errors,[]);assert.equal(p.pages.length,9);assert.ok(p.pages.flatMap(page=>page.blocks).every(b=>b.kakuro.size===5));
});
test("Kakuro tampered sums, duplicate boards and unfit print density are blocked",()=>{
 const b=book(7,3);
 const wrong=structuredClone(b);wrong.slots[0].answer.grid[1][1]=0;assert.ok(compose(wrong,classic).errors.length);
 const dup=structuredClone(b);dup.slots[1].data=structuredClone(dup.slots[0].data);assert.ok(compose(dup,classic).errors.some(x=>x.includes("duplicate")));
 const cramped=compose(book(9,4,"Hard"),{...classic,size:"6x9",density:4,cellText:18,body:16,largePrint:true});assert.ok(cramped.errors.length);
});
