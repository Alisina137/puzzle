import {test} from "node:test";
import assert from "node:assert/strict";
import {generateSudoku,validateSudoku,solveSudoku,sudokuPreset} from "../src/lib/engines/sudoku.ts";
test("4x4 6x6 and 9x9 all difficulty presets are deterministic and uniquely solvable",()=>{
 for(const size of [4,6,9])for(const difficulty of ["Easy","Medium","Hard","Expert"])for(const symmetric of [false,true]){
  const settings={size,difficulty,symmetric};
  for(const seed of [0,-177,321]){const result=generateSudoku(settings,null,seed);assert.deepEqual(validateSudoku(result.data,result.answer),[],JSON.stringify(settings)+" "+seed);assert.deepEqual(result,generateSudoku(settings,null,seed));assert.equal(result.data.clues,result.data.grid.flat().filter(Boolean).length);assert.equal(result.data.difficultyEvidence.unique,true);assert.equal(solveSudoku(result.data.grid).count,1);}
 }
});
test("wrong answer, conflicting givens, multiple solutions and corrupt evidence are rejected",()=>{
 const puzzle=generateSudoku({size:9,difficulty:"Medium",symmetric:true},null,10);
 let data=structuredClone(puzzle.data),answer=structuredClone(puzzle.answer);
 answer.grid[0][0]=(answer.grid[0][0]%9)+1;assert.ok(validateSudoku(data,answer).length);
 data=structuredClone(puzzle.data);data.grid[0][0]=99;assert.ok(validateSudoku(data,puzzle.answer).length);
 data=structuredClone(puzzle.data);data.grid=Array.from({length:9},()=>Array(9).fill(0));data.clues=0;assert.ok(validateSudoku(data,puzzle.answer).length);
 data=structuredClone(puzzle.data);data.difficultyEvidence.unique=false;assert.ok(validateSudoku(data,puzzle.answer).length);
 data=structuredClone(puzzle.data);data.difficultyEvidence.solverNodes+=1;assert.ok(validateSudoku(data,puzzle.answer).length);
 data=structuredClone(puzzle.data);const filled=data.grid.findIndex(row=>row.some(Boolean));const col=data.grid[filled].findIndex(Boolean);data.grid[filled][col]=0;data.clues--;assert.ok(validateSudoku(data,puzzle.answer).length);
});
test("bounded solver handles zero, two and invalid solutions without unbounded search",()=>{
 const ambiguous=Array.from({length:9},()=>Array(9).fill(0));const v=solveSudoku(ambiguous,2,300000);assert.equal(v.count,2);assert.equal(v.timedOut,false);
 const invalid=Array.from({length:4},()=>Array(4).fill(0));invalid[0][0]=1;invalid[0][1]=1;assert.equal(solveSudoku(invalid).count,0);
 const constrained=solveSudoku(ambiguous,2,1);assert.equal(constrained.timedOut,true);
});
test("unique deterministic puzzles for 30 successive signed seeds",()=>{
 const grids=new Set();for(let seed=0;seed<30;seed++){const p=generateSudoku({size:9,difficulty:"Medium",symmetric:true},null,seed);assert.deepEqual(validateSudoku(p.data,p.answer),[]);grids.add(JSON.stringify(p.data.grid));}assert.equal(grids.size,30);
});
test("invalid size, seed and missing setting fields fail closed",()=>{
 assert.throws(()=>generateSudoku({...sudokuPreset("Easy"),size:5},null,0));
 assert.throws(()=>generateSudoku(sudokuPreset("Easy"),null,2147483648));
 assert.throws(()=>generateSudoku({...sudokuPreset("Easy"),symmetric:"yes"},null,10));
});
