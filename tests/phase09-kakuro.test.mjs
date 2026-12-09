import {test} from "node:test";
import assert from "node:assert/strict";
import {generateKakuro,validateKakuro,solveKakuro,kakuroPreset} from "../src/lib/engines/kakuro.ts";
test("Kakuro 5x5 7x7 9x9 generate reproducible uniquely solved clue boards",()=>{
 for(const size of [5,7,9])for(const difficulty of ["Easy","Medium","Hard","Expert"])for(const symmetric of [true,false]){
  const settings={size,difficulty,symmetric};
  for(const seed of [0,21,-98]){const p=generateKakuro(settings,null,seed);assert.deepEqual(validateKakuro(p.data,p.answer),[],JSON.stringify(settings)+" "+seed);assert.deepEqual(p,generateKakuro(settings,null,seed));assert.equal(solveKakuro(p.data).count,1);assert.ok(p.data.givens>=p.data.difficultyEvidence.target);assert.ok(p.data.grid.flat().some(c=>c.kind==="block"&&c.down!==undefined));assert.ok(p.data.grid.flat().some(c=>c.kind==="block"&&c.right!==undefined));}
 }
});
test("Kakuro solutions enforce every sum and nonrepeating digits",()=>{
 const p=generateKakuro({size:7,difficulty:"Hard",symmetric:true},null,11);
 let data=structuredClone(p.data),answer=structuredClone(p.answer);answer.grid[1][1]=0;assert.ok(validateKakuro(data,answer).length);
 answer=structuredClone(p.answer);answer.grid[1][1]=answer.grid[1][2];assert.ok(validateKakuro(data,answer).length);
 data=structuredClone(p.data);const cell=data.grid.flat().find(c=>c.kind==="block"&&c.right!==undefined);cell.right++;assert.ok(validateKakuro(data,p.answer).length);
 data=structuredClone(p.data);data.givens++;assert.ok(validateKakuro(data,p.answer).length);
 data=structuredClone(p.data);data.difficultyEvidence.solverNodes++;assert.ok(validateKakuro(data,p.answer).length);
 data=structuredClone(p.data);data.grid[1][1]={kind:"block"};assert.ok(validateKakuro(data,p.answer).length);
});
test("Kakuro exact solver rejects invalid partial digits and respects search limits",()=>{
 const p=generateKakuro({size:9,difficulty:"Easy",symmetric:false},null,21);
 assert.equal(solveKakuro({...p.data,grid:p.data.grid.map(row=>row.map(cell=>cell.kind==="white"?{...cell,given:null}:cell))},2,1).timedOut,true);
 const bad=structuredClone(p.data);bad.grid[1][1].given=9;bad.grid[1][2].given=9;assert.equal(solveKakuro(bad).count,0);
});
test("Kakuro distinct puzzle boards across 20 signed seeds and invalid settings fail closed",()=>{
 const grids=new Set();for(let seed=0;seed<20;seed++){const p=generateKakuro({size:7,difficulty:"Medium",symmetric:true},null,seed);grids.add(JSON.stringify(p.data.grid));}assert.equal(grids.size,20);
 assert.throws(()=>generateKakuro({...kakuroPreset("Easy"),size:6},null,1));
 assert.throws(()=>generateKakuro(kakuroPreset("Easy"),null,2147483648));
 assert.throws(()=>generateKakuro({...kakuroPreset("Easy"),difficulty:"Impossible"},null,9));
});
