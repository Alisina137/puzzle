import {test} from "node:test";import assert from "node:assert/strict";import {performance} from "node:perf_hooks";import {engineRegistry} from "../src/lib/engines/registry.ts";import {normalizeEntries,subSeed} from "../src/lib/engines/word-search.ts";import {THEME_WORDS} from "../src/modules/theme/word-lists/index.ts";import {mixedTypes,mixSchedule} from "../src/lib/mixed-book.ts";import {validatePuzzleContent,puzzleContentIdentity} from "../src/lib/book-integrity.ts";import {compose,renderPlan} from "../src/modules/pdf/composer.ts";import {classic} from "../src/lib/composer-contract.ts";
const words=normalizeEntries(THEME_WORDS.animals).entries;
const typeMap={"word-search":"wordsearch",maze:"maze","word-scramble":"wordscramble",crossword:"crossword","secret-code":"secretcode",sudoku:"sudoku",kakuro:"kakuro",nonogram:"nonogram","mirror-drawing":"mirrordrawing","odd-one-out":"oddoneout"};
test("V1 benchmark: 30 mixed puzzles, verified unique answers, full measured print interior",{timeout:120000},async t=>{
 const seed=14001,mix={type:"mixed",version:1,seed,order:"interleaved",sections:mixedTypes.map((type,i)=>({type,count:3,difficulty:"Easy",recipe:{type,version:1,seed:subSeed(seed,i),settings:engineRegistry[type].defaults("Easy")}}))};
 const seen=new Set(),timings=new Map();let totalAttempts=0;
 const start=performance.now(),slots=mixSchedule(mix).map((index,i)=>{const s=mix.sections[index],e=engineRegistry[s.type],resource=["word-search","word-scramble","crossword","secret-code"].includes(s.type)?words:null;let result;
 const startEngine=performance.now();for(let attempt=0;attempt<12&&!result;attempt++){totalAttempts++;try{const candidate=e.generate(s.recipe.settings,resource,subSeed(s.recipe.seed,i,attempt));const key=puzzleContentIdentity(candidate.data);if(!seen.has(key)&&validatePuzzleContent(candidate.data,candidate.answer).length===0){seen.add(key);result=candidate}}catch{}}
 assert.ok(result,"Generation failed: "+s.type+" slot "+i);timings.set(s.type,(timings.get(s.type)??0)+performance.now()-startEngine);
 return {id:"s"+i,puzzleId:"p"+i,versionId:"v"+i,versionPuzzleId:"p"+i,number:i+1,type:typeMap[s.type],data:{...result.data,_studioMixSlot:i},answer:result.answer,valid:true,qualityScore:100};});
 const generationMs=performance.now()-start;assert.equal(seen.size,30);
 const source={title:"V1 mixed production benchmark",revision:"2026-12-10T00:00:00Z",status:"ready",rights:true,count:30,mix,slots};
 const planStart=performance.now(),plan=compose(source,{...classic,size:"8.5x11",purpose:"print"}),planMs=performance.now()-planStart;assert.deepEqual(plan.errors,[]);assert.equal(plan.pages.length,61);
 const renderStart=performance.now(),pdf=await renderPlan(plan),renderMs=performance.now()-renderStart;assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
 t.diagnostic(JSON.stringify({puzzles:30,pages:61,totalAttempts,generationMs:Math.round(generationMs),planMs:Math.round(planMs),renderMs:Math.round(renderMs),pdfBytes:pdf.length,perEngineTotalMs:Object.fromEntries([...timings].map(([k,v])=>[k,Math.round(v)]))}));
});
