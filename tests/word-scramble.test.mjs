import {test} from "node:test";
import assert from "node:assert/strict";
import {generateScramble,scramblePreset,validateScramble} from "../src/lib/engines/word-scramble.ts";
import {normalizeEntries} from "../src/lib/engines/word-search.ts";
const words=normalizeEntries(["TIGER","GIRAFFE","PANDA","WHALE","DOLPHIN","MONKEY","RABBIT","ZEBRA","FALCON","PARROT","OTTER","BISON","CAMEL","MOOSE","HORSE","LION","ELEPHANT","TURTLE","OCTOPUS","BADGER","COBRA","GARDEN","FLOWERS","SUNFLOWER","ASTRONAUT","SATELLITE","EXPEDITION","OCEANOGRAPHY","BUTTERFLY","CATERPILLAR","CHOCOLATE","NOTEBOOK","MICROSCOPE","TELESCOPE","HORIZON","HOSPITAL","AIRPLANE","DISCOVERY","ADVENTURE","LANDSCAPE","MOUNTAIN","WILDERNESS","CREATURE","SCIENCE","OBSERVATION","SOLUTION","QUESTION","PYRAMID"]).entries;
test("all presets produce deterministic verified scrambled puzzles",()=>{
 for(const difficulty of ["Easy","Medium","Hard","Expert"]){for(const seed of [0,-7,142,2147483647]){const settings=scramblePreset(difficulty);const result=generateScramble(settings,words,seed);assert.deepEqual(validateScramble(result.data,result.answer),[]);assert.deepEqual(result,generateScramble(settings,words,seed));assert.equal(result.data.items.length,settings.count);assert.ok(result.data.items.every((x,i)=>x.scrambled!==result.answer.words[i].word));}}
});
test("tampered answers, hints, duplicate and invalid letters are rejected",()=>{
 const good=generateScramble(scramblePreset("Easy"),words,111);
 for(const kind of ["answer","hint","letters","same","count","duplicate"]){const p=structuredClone(good.data),a=structuredClone(good.answer);if(kind==="answer")a.words[0].word="UNRELATED";if(kind==="hint")p.items[0].hint="!";if(kind==="letters")p.items[0].scrambled="***";if(kind==="same")p.items[0].scrambled=a.words[0].word;if(kind==="count")p.items.pop();if(kind==="duplicate")a.words[1]=a.words[0];assert.notDeepEqual(validateScramble(p,a),[],kind);}
});
test("canonical answer checksum rejects alternate valid letter rearrangements",()=>{
 const result=generateScramble(scramblePreset("Hard"),words,15);const answer=structuredClone(result.answer);const original=answer.words[0].word;const reversed=[...original].reverse().join("");assert.notEqual(original,reversed);answer.words[0].word=reversed;assert.ok(validateScramble(result.data,answer).some(e=>e.includes("checksum")));
});
test("insufficient distinct source and illegal constraints fail closed",()=>{
 const config=scramblePreset("Medium");assert.throws(()=>generateScramble(config,words.slice(0,2),0),/Not enough/);
 assert.throws(()=>generateScramble({...config,minLength:14,maxLength:4},words,0));
 assert.throws(()=>generateScramble(config,words,2147483648),/seed/);
});
test("at least 30 distinct samples have independently verified solutions",()=>{
 const fingerprints=new Set();for(let seed=0;seed<30;seed++){const v=generateScramble(scramblePreset("Medium"),words,seed);assert.deepEqual(validateScramble(v.data,v.answer),[]);fingerprints.add(JSON.stringify(v.data.items));}assert.equal(fingerprints.size,30);
});
