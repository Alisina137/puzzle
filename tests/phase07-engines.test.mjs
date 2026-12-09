import {test} from "node:test";import assert from "node:assert/strict";
import {crosswordPreset,generateCrossword,validateCrossword} from "../src/lib/engines/crossword.ts";
import {secretCodePreset,generateSecretCode,validateSecretCode} from "../src/lib/engines/secret-code.ts";
import {normalizeEntries,subSeed} from "../src/lib/engines/word-search.ts";
const pool=normalizeEntries(["ELEPHANT","GIRAFFE","DOLPHIN","PENGUIN","TIGER","ZEBRA","MONKEY","LION","BEAR","EAGLE","WHALE","SHARK","BUTTERFLY","HORSE","OWL","RABBIT","SNAKE","TURTLE","WOLF","DEER","FOX","PANDA","KOALA","CHEETAH","RHINOCEROS","KANGAROO","GORILLA","LEOPARD","HYENA","JAGUAR","PUMA","BISON","MOOSE","ELK","CAMEL","LLAMA","ALPACA","MEERKAT","FERRET","OTTER","SEAL","WALRUS","FLAMINGO","PARROT","HAWK","FALCON","CROW","RAVEN","SPARROW","ROBIN","BLUEBIRD","CARDINAL","HUMMINGBIRD","WOODPECKER","PIGEON","SEAGULL","PELICAN"]).entries;
test("Crossword deterministic, connected and correct clues across difficulty presets",()=>{
 for(const level of ["Easy","Medium","Hard","Expert"]){const s=crosswordPreset(level);for(const seed of [17,0,12345]){const p=generateCrossword(s,pool,seed);assert.deepEqual(validateCrossword(p.data,p.answer),[]);assert.deepEqual(generateCrossword(s,pool,seed),p);assert.equal(p.data.entries.length,s.count);assert.ok(p.data.entries.some(e=>e.direction==="down"));}}
});
test("Crossword answer tampering, clue corruption and disconnected cells fail",()=>{
 const a=generateCrossword(crosswordPreset("Medium"),pool,12);let d=structuredClone(a.data),answer=structuredClone(a.answer);
 answer.words[0].word="WRONG";assert.notDeepEqual(validateCrossword(d,answer),[]);
 d=structuredClone(a.data);d.entries[0]=null;assert.notDeepEqual(validateCrossword(d,a.answer),[]);
 d=structuredClone(a.data);d.entries[0].number=99;assert.ok(validateCrossword(d,a.answer).length);
 d=structuredClone(a.data);d.entries[0].clue="FAKE";assert.ok(validateCrossword(d,a.answer).some(e=>e.includes("Clue")));
 d=structuredClone(a.data);d.grid[0][0]="Z";assert.notDeepEqual(validateCrossword(d,a.answer),[]);
});
test("Secret Code deterministic cipher, hints and same-code-alphabet across entries",()=>{
 for(const level of ["Easy","Medium","Hard","Expert"]){const s=secretCodePreset(level);for(const seed of [0,-125,777]){const p=generateSecretCode(s,pool,seed);assert.deepEqual(validateSecretCode(p.data,p.answer),[]);assert.deepEqual(generateSecretCode(s,pool,seed),p);assert.equal(p.data.hints.length,s.revealed);const used=new Set(p.answer.words.flatMap(row=>[...row.word]));assert.ok(p.data.hints.every(h=>used.has(h.letter)));assert.equal(new Set(p.answer.alphabet).size,26);}}
});
test("Secret Code rejects changed cipher, forged solution and mismatched hints",()=>{
 const p=generateSecretCode(secretCodePreset("Medium"),pool,322);
 let d=structuredClone(p.data),a=structuredClone(p.answer);a.words[0].word="FAKE";assert.notDeepEqual(validateSecretCode(d,a),[]);
 d=structuredClone(p.data);d.items[0].codes[0]=27;assert.notDeepEqual(validateSecretCode(d,p.answer),[]);
 d=structuredClone(p.data);d.hints[0].letter="!";assert.notDeepEqual(validateSecretCode(d,p.answer),[]);
 a=structuredClone(p.answer);[a.alphabet[0],a.alphabet[1]]=[a.alphabet[1],a.alphabet[0]];assert.notDeepEqual(validateSecretCode(p.data,a),[]);
});
test("Both engines reject short resources and invalid bounds",()=>{
 assert.throws(()=>generateCrossword(crosswordPreset("Medium"),pool.slice(0,1),1),/eligible/);
 assert.throws(()=>generateSecretCode(secretCodePreset("Medium"),pool.slice(0,1),1),/eligible/);
 assert.throws(()=>generateCrossword({...crosswordPreset("Easy"),size:5},pool,1));
 assert.throws(()=>generateSecretCode({...secretCodePreset("Easy"),revealed:12},pool,1));
});
