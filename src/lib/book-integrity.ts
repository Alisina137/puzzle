import {validateOdd,oddIdentity,type OddPayload,type OddAnswer} from "./engines/odd-one-out";
import {validateMirror,segmentKey,segmentSchema,type MirrorPayload,type MirrorAnswer} from "./engines/mirror-drawing";
import {validateNonogram,type NonogramPayload,type NonogramAnswer} from "./engines/nonogram";
import {validateKakuro,type KakuroPayload,type KakuroAnswer} from "./engines/kakuro";
import {validateSudoku,type SudokuPayload,type SudokuAnswer} from "./engines/sudoku";
import {validateCrossword,type CrosswordPayload,type CrosswordAnswer} from "./engines/crossword";
import {validateSecretCode,type SecretCodePayload,type SecretCodeAnswer} from "./engines/secret-code";
import {validateScramble,type ScramblePayload,type ScrambleAnswer} from "./engines/word-scramble";
import {validateMaze,type MazePayload,type MazeAnswer} from "./engines/maze";
import {validateStandard,type WordSearchPayload,type WordSearchAnswer} from "./engines/word-search";
export function validateWordSearch(content: unknown, solution: unknown): string[] {
  const p = (content ?? {}) as Record<string,unknown>;
  const s = (solution ?? {}) as Record<string,unknown>;
  const grid = p.grid, words = p.words, answers = s.words;
  const errors: string[] = [];
  if (!Array.isArray(grid) || !grid.length || grid.length > 25 || !Array.isArray(grid[0]) || !grid[0].length || grid[0].length > 25 ||
      !grid.every(row => Array.isArray(row) && row.length === grid[0].length && row.every(cell => typeof cell === "string" && /^[A-Z]$/.test(cell)))) return ["Invalid letter grid"];
  if (!Array.isArray(words) || !words.length || words.length > 30 || !words.every(w => typeof w === "string" && /^[A-Z]{2,25}$/.test(w)) || new Set(words).size !== words.length) return ["Invalid or duplicate word list"];
  if (JSON.stringify(s.grid) !== JSON.stringify(grid)) errors.push("Solution grid does not match puzzle");
  if (!Array.isArray(answers) || answers.length !== words.length) return [...errors, "Missing or extra solution words"];
  const seen = new Set<string>();
  for (const entry of answers) {
    const a = (entry ?? {}) as Record<string,unknown>;
    if (typeof a.word !== "string" || !words.includes(a.word) || seen.has(a.word)) { errors.push("Unexpected or duplicate solution word"); continue; }
    seen.add(a.word);
    const coords = [a.startRow,a.startCol,a.endRow,a.endCol];
    if (!coords.every(Number.isInteger)) { errors.push("Invalid coordinates"); continue; }
    const [r,c,er,ec] = coords as number[];
    const steps = a.word.length-1, dr=(er-r)/steps, dc=(ec-c)/steps;
    if (![dr,dc].every(x=>[-1,0,1].includes(x)) || (dr===0&&dc===0) || r<0 || c<0 || er<0 || ec<0 || r>=grid.length || er>=grid.length || c>=grid[0].length || ec>=grid[0].length) { errors.push("Invalid solution path"); continue; }
    for(let i=0;i<a.word.length;i++) if(grid[r+i*dr]?.[c+i*dc]!==a.word[i]) {errors.push("Solution letters do not match "+a.word);break;}
  }
  if(p.engine==="word-search")errors.push(...validateStandard(p as unknown as WordSearchPayload,s as unknown as WordSearchAnswer));
  return errors;
}
export function validatePuzzleContent(content:unknown,solution:unknown):string[]{
 const p=content as {engine?:string}|null;
 if(p?.engine!==undefined&&!["word-search","odd-one-out","mirror-drawing","nonogram","kakuro","sudoku","crossword","secret-code","maze","word-scramble"].includes(p.engine))return ["Unsupported puzzle engine"];
 try{return p?.engine==="odd-one-out"?validateOdd(p as OddPayload,solution as OddAnswer):p?.engine==="mirror-drawing"?validateMirror(p as MirrorPayload,solution as MirrorAnswer):p?.engine==="nonogram"?validateNonogram(p as NonogramPayload,solution as NonogramAnswer):p?.engine==="kakuro"?validateKakuro(p as KakuroPayload,solution as KakuroAnswer):p?.engine==="sudoku"?validateSudoku(p as SudokuPayload,solution as SudokuAnswer):p?.engine==="crossword"?validateCrossword(p as CrosswordPayload,solution as CrosswordAnswer):p?.engine==="secret-code"?validateSecretCode(p as SecretCodePayload,solution as SecretCodeAnswer):p?.engine==="maze"?validateMaze(p as MazePayload,solution as MazeAnswer):p?.engine==="word-scramble"?validateScramble(p as ScramblePayload,solution as ScrambleAnswer):validateWordSearch(content,solution);}catch{return ["Malformed puzzle or answer"];}
}
export function puzzleContentIdentity(content:unknown):string{
 const p=content as {engine?:string;cells?:unknown;grid?:unknown}|null;
 return JSON.stringify(p?.engine==="odd-one-out"?oddIdentity(p as OddPayload):p?.engine==="mirror-drawing"?{size:(p as MirrorPayload).settings?.size,axis:(p as MirrorPayload).settings?.axis,segments:Array.isArray((p as MirrorPayload).segments)&&(p as MirrorPayload).segments.every(s=>segmentSchema.safeParse(s).success)?(p as MirrorPayload).segments.map(segmentKey).sort():null}:p?.engine==="nonogram"?{rowClues:(p as NonogramPayload).rowClues,columnClues:(p as NonogramPayload).columnClues}:p?.engine==="kakuro"?{grid:p.grid}:p?.engine==="sudoku"?{grid:p.grid}:p?.engine==="crossword"?{grid:p.grid,entries:(p as {entries?:unknown}).entries}:p?.engine==="secret-code"?{items:(p as {items?:unknown}).items,hints:(p as {hints?:unknown}).hints}:p?.engine==="maze"?p.cells:p?.engine==="word-scramble"?{items:(p as {items?:unknown}).items}:p?.grid??null);
}
export function isCompleteBook(expected:number,actual:number,invalid:number):boolean {
  return Number.isInteger(expected) && expected>0 && expected===actual && invalid===0;
}
export function exactPermutation(expected:string[],supplied:string[]):boolean {
  return expected.length===supplied.length && new Set(expected).size===expected.length && new Set(supplied).size===supplied.length && supplied.every(id=>expected.includes(id));
}
