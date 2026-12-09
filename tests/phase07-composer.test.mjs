import {test} from "node:test";
import assert from "node:assert/strict";
import {generateCrossword,crosswordPreset} from "../src/lib/engines/crossword.ts";
import {generateSecretCode,secretCodePreset} from "../src/lib/engines/secret-code.ts";
import {normalizeEntries,subSeed} from "../src/lib/engines/word-search.ts";
import {compose,renderPlan} from "../src/modules/pdf/composer.ts";
import {classic} from "../src/lib/composer-contract.ts";
const words=normalizeEntries(["ELEPHANT","GIRAFFE","DOLPHIN","PENGUIN","TIGER","ZEBRA","MONKEY","LION","BEAR","EAGLE","WHALE","SHARK","BUTTERFLY","HORSE","OWL","RABBIT","SNAKE","TURTLE","WOLF","DEER","FOX","PANDA","KOALA","CHEETAH","RHINOCEROS","KANGAROO","GORILLA","LEOPARD","HYENA","JAGUAR","PUMA","BISON","MOOSE","ELK","CAMEL","LLAMA","ALPACA","MEERKAT","FERRET","OTTER","SEAL","WALRUS","FLAMINGO","PARROT","HAWK","FALCON","CROW","RAVEN","SPARROW","ROBIN","BLUEBIRD","CARDINAL","HUMMINGBIRD","WOODPECKER","PIGEON","SEAGULL","PELICAN"]).entries;
function book(type,count=20,level="Easy"){
 const slots=Array.from({length:count},(_,i)=>{
  const p=type==="crossword"?generateCrossword(crosswordPreset(level),words,subSeed(7813,i)):generateSecretCode(secretCodePreset(level),words,subSeed(7813,i));
  return {id:"s"+i,puzzleId:"p"+i,versionId:"v"+i,versionPuzzleId:"p"+i,number:i+1,data:p.data,answer:p.answer,valid:true,type:type==="crossword"?"crossword":"secretcode",qualityScore:100};
 });
 return {title:"Verified Phase 07 activity book",revision:"2026-12-09T00:00:00.000Z",count,status:"ready",rights:true,slots};
}
test("Crossword 20-puzzle A4 layout, Across and Down clues, PDF with embedded font",async()=>{
 const p=compose(book("crossword"),classic);
 assert.deepEqual(p.errors,[]);assert.equal(p.pages.length,41);
 assert.ok(p.pages.flatMap(v=>v.blocks).every(b=>b.crossword?.filled.length===11&&b.crossword.clues.length>=4));
 const pdf=await renderPlan(p);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.ok(pdf.includes(Buffer.from("/FontFile2")));
});
test("Secret Code 20-puzzle 6x9 print workbook with canonical answers",async()=>{
 const p=compose(book("secret-code"),{...classic,size:"6x9",purpose:"print",gutter:18});
 assert.deepEqual(p.errors,[]);assert.equal(p.width,432);assert.equal(p.height,648);
 assert.ok(p.pages.flatMap(v=>v.blocks).every(b=>b.secretCode?.rows.length===4));
 const pdf=await renderPlan(p);assert.ok(pdf.includes(Buffer.from("/FontFile2")));assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
});
test("Expert Crossword A4 page is measured without clipped clue lines",()=>{
 const p=compose(book("crossword",4,"Expert"),{...classic});assert.deepEqual(p.errors,[]);
 for(const b of p.pages.flatMap(page=>page.blocks)){const clueEnd=b.crossword.clueY+b.crossword.clues.length*b.crossword.clueStep;assert.ok(clueEnd<=b.box.y+b.box.h-1,"Clue list exceeds page content box");assert.ok(b.cell>=Math.max(7,p.layout.cellText*1.2));}
});
test("Phase 07 separate answers and tamper blockers",async()=>{
 for(const type of ["crossword","secret-code"]){
  const b=book(type,4),p=compose(b,{...classic,answers:"separate"});
  assert.deepEqual(p.errors,[]);assert.equal(p.answerPages.length,4);
  assert.equal((await renderPlan(p,true)).subarray(0,5).toString(),"%PDF-");
  const tampered=structuredClone(b);
  if(type==="crossword")tampered.slots[0].answer.words[0].word="UNRELATED";
  else tampered.slots[0].answer.alphabet[0]=99;
  assert.ok(compose(tampered,classic).errors.length,"tampered "+type+" must fail preflight");
  assert.ok(compose({...b,rights:false},classic).errors.some(e=>e.toLowerCase().includes("rights")));
  const dup=structuredClone(b);dup.slots[1].data=structuredClone(dup.slots[0].data);
  assert.ok(compose(dup,classic).errors.length);
 }
});
