import test from "node:test";
import assert from "node:assert/strict";
import {generateMaze,mazePreset,validateMaze} from "../src/lib/engines/maze.ts";

for(const size of [mazePreset("Easy"),mazePreset("Medium"),mazePreset("Hard"),mazePreset("Expert")]){
 test("perfect maze "+size.rows+"x"+size.columns+" is deterministic and valid",()=>{
  const a=generateMaze(size,null,12345),b=generateMaze(size,null,12345);
  assert.deepEqual(a,b);
  assert.deepEqual(validateMaze(a.data,a.answer),[]);
  assert.equal(a.answer.path[0].row,0);
  assert.equal(a.answer.path.at(-1).row,size.rows-1);
 });
}
test("rejects path corruption and boundary corruption",()=>{
 const x=generateMaze(mazePreset("Easy"),null,7);
 const path={path:x.answer.path.map(p=>({...p}))};
 path.path[0]={row:4,col:4};
 assert.notEqual(validateMaze(x.data,path).length,0);
 const broken=structuredClone(x.data);
 broken.cells[0][0].west=true;
 assert.notEqual(validateMaze(broken,x.answer).length,0);
});
test("rejects cycles and disconnected graphs",()=>{
 const x=generateMaze(mazePreset("Medium"),null,2);
 const broken=structuredClone(x.data);
 // A connected perfect maze always has a neighboring wall somewhere.
 let found=false;
 for(let r=0;r<broken.settings.rows&&!found;r++)for(let c=0;c<broken.settings.columns-1&&!found;c++){
  if(broken.cells[r][c].east){broken.cells[r][c].east=false;broken.cells[r][c+1].west=false;found=true;}
 }
 assert.equal(found,true);
 assert.notEqual(validateMaze(broken,x.answer).length,0);
});
