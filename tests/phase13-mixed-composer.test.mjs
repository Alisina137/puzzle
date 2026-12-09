import {test} from "node:test";import assert from "node:assert/strict";
import {mixedTypes,mixedLabels,mixSchedule,mixedIntegrity} from "../src/lib/mixed-book.ts";
import {engineRegistry} from "../src/lib/engines/registry.ts";
import {normalizeEntries,subSeed} from "../src/lib/engines/word-search.ts";
import {THEME_WORDS} from "../src/modules/theme/word-lists/index.ts";
import {validatePuzzleContent} from "../src/lib/book-integrity.ts";
import {compose,renderPlan} from "../src/modules/pdf/composer.ts";
import {classic} from "../src/lib/composer-contract.ts";
const entries=normalizeEntries(THEME_WORDS.animals).entries;
const types={"word-search":"wordsearch",maze:"maze","word-scramble":"wordscramble",crossword:"crossword","secret-code":"secretcode",sudoku:"sudoku",kakuro:"kakuro",nonogram:"nonogram","mirror-drawing":"mirrordrawing","odd-one-out":"oddoneout"};
function fixture(){
 const mix={type:"mixed",version:1,seed:77191,order:"interleaved",sections:mixedTypes.map((type,i)=>({type,count:1,difficulty:"Easy",recipe:{type,version:1,seed:subSeed(77191,i,0),settings:engineRegistry[type].defaults("Easy")}}))};
 const slots=mixSchedule(mix).map((index,i)=>{const s=mix.sections[index],engine=engineRegistry[s.type],resource=["word-search","word-scramble","crossword","secret-code"].includes(s.type)?entries:null;let p;
 for(let attempt=0;attempt<12&&!p;attempt++){try{p=engine.generate(s.recipe.settings,resource,subSeed(s.recipe.seed,i,attempt));}catch{}}
 assert.ok(p,"Unable to generate "+s.type);const data={...p.data,_studioMixSlot:i};assert.deepEqual(validatePuzzleContent(data,p.answer),[]);
 return {id:"s"+i,puzzleId:"p"+i,versionId:"v"+i,versionPuzzleId:"p"+i,number:i+1,type:types[s.type],data,answer:p.answer,valid:true,qualityScore:100};});
 return {title:"Ten engine mixed book",revision:"2026-12-10T00:00:00Z",status:"ready",rights:true,count:slots.length,mix,slots};
}
test("All ten engine types share one measured mixed book with correct labels and canonical answers",async()=>{const b=fixture();assert.equal(mixedIntegrity(b.mix,b.slots.map(s=>s.data)),0);const p=compose(b,classic);assert.deepEqual(p.errors,[]);assert.equal(p.pages.length,21);
 const puzzleBlocks=p.pages.filter(x=>x.kind==="puzzles").flatMap(x=>x.blocks),answerBlocks=p.pages.filter(x=>x.kind==="answers").flatMap(x=>x.blocks);
 assert.deepEqual(puzzleBlocks.map(x=>x.label),mixedTypes.map((type,i)=>"Puzzle "+(i+1)+" - "+mixedLabels[type]));assert.deepEqual(answerBlocks.map(x=>x.label),mixedTypes.map((type,i)=>"Solution "+(i+1)+" - "+mixedLabels[type]));
 assert.ok(puzzleBlocks[5].sudoku);assert.ok(answerBlocks[6].kakuro);assert.ok(answerBlocks[0].paths.length);assert.ok(answerBlocks[9].odd.indices);assert.equal(puzzleBlocks[9].odd.indices,undefined);
 assert.equal((await renderPlan(p)).subarray(0,5).toString(),"%PDF-");
 const after=compose(b,{...classic,answers:"after"});assert.deepEqual(after.errors,[]);assert.equal(after.pages[1].kind,"puzzles");assert.equal(after.pages[2].kind,"answers");
 const separate=compose(b,{...classic,answers:"separate"});assert.deepEqual(separate.errors,[]);assert.equal(separate.answerPages.length,10);assert.equal((await renderPlan(separate,true)).subarray(0,5).toString(),"%PDF-");
 const reordered={...b,slots:[...b.slots].reverse().map((s,i)=>({...s,number:i+1}))};assert.deepEqual(compose(reordered,classic).errors,[]);});
test("Mixed export rejects incorrect slot provenance, tampered canonical answers and unapproved rights",()=>{const b=fixture();const wrong=structuredClone(b);wrong.slots[1].data._studioMixSlot=0;assert.ok(compose(wrong,classic).errors.some(e=>e.includes("planned slots")));const invalid=structuredClone(b);invalid.slots[9].answer.indices[0]=(invalid.slots[9].answer.indices[0]+1)%invalid.slots[9].data.settings.choices;assert.ok(compose(invalid,classic).errors.length);assert.ok(compose({...b,rights:false},classic).errors.some(e=>e.includes("rights")));});
