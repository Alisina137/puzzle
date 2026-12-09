import test from "node:test";
import assert from "node:assert/strict";
import {generateMaze,mazePreset} from "../src/lib/engines/maze.ts";
import {compose,renderPlan} from "../src/modules/pdf/composer.ts";
import {classic} from "../src/lib/composer-contract.ts";
const slots=Array.from({length:20},(_,i)=>{const p=generateMaze(mazePreset("Hard"),null,i+2026);return {id:"m"+i,puzzleId:"p"+i,versionId:"v"+i,versionPuzzleId:"p"+i,number:i+1,data:p.data,answer:p.answer,valid:true,type:"maze"};});
const book={title:"Maze interior",revision:"2026-12-09T00:00:00.000Z",count:20,status:"ready",rights:true,slots};
test("maze booklet renders vector walls and solutions with no preflight blockers",async()=>{
 const plan=compose(book,{...classic,size:"6x9",purpose:"print",gutter:18});assert.deepEqual(plan.errors,[]);
 assert.equal(plan.pages.length,41);
 assert.equal(plan.pages.filter(x=>x.kind==="answers").length,20);
 assert.ok(plan.pages.flatMap(x=>x.blocks).every(b=>b.maze?.cells.length===24&&b.cell>=4));
 const pdf=await renderPlan(plan);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
});
test("40x40 difficult maze fits readable vector geometry on A4 and Letter",()=>{
 const m=generateMaze(mazePreset("Expert"),null,123);
 const one={...book,count:1,slots:[{...slots[0],data:m.data,answer:m.answer}]};
 for(const size of ["A4","Letter"]){const p=compose(one,{...classic,size});assert.deepEqual(p.errors,[]);assert.ok(p.pages[1].blocks[0].cell>=4);}
});
test("corrupt Maze answer prevents print/export",()=>{
 const tampered=structuredClone(book);tampered.slots[0].answer={path:[]};
 assert.ok(compose(tampered,classic).errors.length);
});
