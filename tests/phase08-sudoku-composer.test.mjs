import {test} from "node:test";
import assert from "node:assert/strict";
import {generateSudoku} from "../src/lib/engines/sudoku.ts";
import {subSeed} from "../src/lib/engines/word-search.ts";
import {compose,renderPlan} from "../src/modules/pdf/composer.ts";
import {classic} from "../src/lib/composer-contract.ts";
function book(size=9,count=20,difficulty="Medium",symmetric=true){
 const slots=Array.from({length:count},(_,i)=>{const result=generateSudoku({size,difficulty,symmetric},null,subSeed(9024,i));return {id:"link"+i,puzzleId:"p"+i,versionId:"v"+i,versionPuzzleId:"p"+i,number:i+1,data:result.data,answer:result.answer,valid:true,type:"sudoku",qualityScore:100};});
 return {title:"Verified Sudoku activity book",revision:"2026-12-09T00:00:00.000Z",count,status:"ready",rights:true,slots};
}
test("20 9x9 Sudoku puzzles and answers export as measured embedded-font PDF",async()=>{
 const plan=compose(book(9),classic);assert.deepEqual(plan.errors,[]);assert.equal(plan.pages.length,41);assert.ok(plan.pages.flatMap(p=>p.blocks).every(b=>b.sudoku?.size===9&&b.sudoku.boxRows===3&&b.sudoku.boxCols===3));const pdf=await renderPlan(plan);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.includes(Buffer.from("/FontFile2")));
});
test("4x4 and 6x6 have correct box shapes and separate answer PDFs",async()=>{
 for(const size of [4,6]){const plan=compose(book(size,4,"Easy"),{...classic,answers:"separate"});assert.deepEqual(plan.errors,[]);assert.equal(plan.answerPages.length,4);assert.ok(plan.pages.flatMap(p=>p.blocks).every(b=>b.sudoku.boxRows===2&&b.sudoku.boxCols===(size===4?2:3)));const bytes=await renderPlan(plan,true);assert.equal(bytes.subarray(0,5).toString(),"%PDF-");}
});
test("6x9 print book preserves all Sudoku grid and solution pages",async()=>{
 const plan=compose(book(9,20,"Easy"),{...classic,size:"6x9",purpose:"print",gutter:18});assert.deepEqual(plan.errors,[]);assert.equal(plan.width,432);assert.equal(plan.height,648);assert.equal(plan.pages.flatMap(p=>p.blocks).length,40);const bytes=await renderPlan(plan);assert.ok(bytes.includes(Buffer.from("/FontFile2")));
});
test("tampered solution, duplicate grids, missing rights and unfit density block export",()=>{
 const original=book(9,3);
 const wrong=structuredClone(original);wrong.slots[0].answer.grid[0][0]=99;assert.ok(compose(wrong,classic).errors.some(e=>e.includes("invalid")));
 const dup=structuredClone(original);dup.slots[1].data=structuredClone(dup.slots[0].data);assert.ok(compose(dup,classic).errors.some(e=>e.includes("duplicate")));
 assert.ok(compose({...original,rights:false},classic).errors.some(e=>e.includes("rights")));
 const tight=compose(book(9,4),{...classic,size:"6x9",density:4,cellText:16,largePrint:true,body:16});assert.ok(tight.errors.length>0);
});
