import {test} from "node:test";
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {engineRegistry} from "../src/lib/engines/registry.ts";
import {normalizeEntries,subSeed} from "../src/lib/engines/word-search.ts";
import {THEME_WORDS} from "../src/modules/theme/word-lists/index.ts";
import {mixedTypes} from "../src/lib/mixed-book.ts";
import {validatePuzzleContent,puzzleContentIdentity} from "../src/lib/book-integrity.ts";
import {compose,renderPlan} from "../src/modules/pdf/composer.ts";
import {classic} from "../src/lib/composer-contract.ts";
const words=normalizeEntries(Object.values(THEME_WORDS).flat(),true).entries;
const wordTypes=["word-search","word-scramble","crossword","secret-code"];
const aliases={"word-search":"wordsearch",maze:"maze","word-scramble":"wordscramble",crossword:"crossword","secret-code":"secretcode",sudoku:"sudoku",kakuro:"kakuro",nonogram:"nonogram","mirror-drawing":"mirrordrawing","odd-one-out":"oddoneout"};
for(const [engineIndex,type] of mixedTypes.entries())test("A17 C09: 30 validated samples per standard preset, "+type,{timeout:300000},async t=>{
 const engine=engineRegistry[type],resource=wordTypes.includes(type)?words:null,levels=type==="word-search"?["Easy","Medium","Hard"]:["Easy","Medium","Hard","Expert"],settings=levels.flatMap(level=>type==="sudoku"?[4,6,9].map(size=>({level,config:{...engine.defaults(level),size}})):[{level,config:engine.defaults(level)}]);
 let accepted=0,rejected=0,elapsed=performance.now(),slots=[];
 for(const [presetIndex,{level,config}] of settings.entries()){
  const seen=new Set();
  for(let i=0;i<30;i++){let candidate;for(let attempt=0;attempt<12;attempt++){
    const seed=subSeed(17001+engineIndex*100+presetIndex,i,attempt);let result;try{result=engine.generate(config,resource,seed);}catch{rejected++;continue;}const errors=validatePuzzleContent(result.data,result.answer),identity=puzzleContentIdentity(result.data);if(errors.length||seen.has(identity)){rejected++;continue;}assert.deepEqual(engine.validate(result.data,result.answer),[]);seen.add(identity);candidate=result;break;
   }assert.ok(candidate,type+" "+level+" "+JSON.stringify(config)+" sample "+(i+1));accepted++;
   if(presetIndex===0&&i<12)slots.push({id:"s"+i,puzzleId:"p"+i,versionId:"v"+i,versionPuzzleId:"p"+i,number:i+1,type:aliases[type],data:candidate.data,answer:candidate.answer,valid:true,qualityScore:100});
  }
  assert.equal(seen.size,30);
 }
 const source={title:"Release "+type,revision:"2026-12-10T00:00:00Z",status:"ready",rights:true,count:12,slots};const files=[];const short=compose({...source,count:10,slots:slots.slice(0,10)},{...classic,size:"8.5x11",purpose:"print",front:false});assert.ok(short.errors.some(e=>e.includes("24–300 interior pages")),"Print minimum remains enforced");
 for(const [size,purpose] of [["A4","digital"],["Letter","digital"],["8.5x11","print"]]){const plan=compose(source,{...classic,size,purpose,front:false});assert.deepEqual(plan.errors,[],type+" "+size+" "+purpose);assert.equal(plan.pages.length,24);const pdf=await renderPlan(plan);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");assert.equal((pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length,24);files.push({size,purpose,bytes:pdf.length});}
 t.diagnostic(JSON.stringify({type,presets:settings.length,accepted,rejected,elapsedMs:Math.round(performance.now()-elapsed),files}));
});
