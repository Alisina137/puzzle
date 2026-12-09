import {generateWordSearch,validateStandard,preset,type WordSearchSettings,type Entry,type WordSearchPayload,type WordSearchAnswer} from "./word-search";
import {generateMaze,validateMaze,mazePreset,mazeIdentity,type MazePayload,type MazeAnswer,type MazeSettings} from "./maze";
export interface Engine<C,P,A,R>{slug:string;version:number;label:string;category:string;instructions:string;defaults:(difficulty:string)=>C;generate:(config:C,resource:R,seed:number)=>{data:P;answer:A;difficultyScore:{score:number;label:string;breakdown:object};qualityScore:number};validate:(data:P,answer:A)=>string[];}
const wordSearch={slug:"word-search",version:1,label:"Word Search",category:"Word",instructions:"Find every listed word along an allowed straight direction without wrapping.",defaults:preset,generate:generateWordSearch,validate:validateStandard} satisfies Engine<WordSearchSettings,WordSearchPayload,WordSearchAnswer,Entry[]>;
const maze={slug:"maze",version:1,label:"Maze",category:"Logic",instructions:"Follow open passages from Start to Finish without crossing walls.",defaults:mazePreset,generate:generateMaze,validate:validateMaze} satisfies Engine<MazeSettings,MazePayload,MazeAnswer,null>;
export const engineRegistry={"word-search":wordSearch,maze} as const;
export function engineFor(slug:"word-search"|"wordsearch"):typeof wordSearch;
export function engineFor(slug:"maze"):typeof maze;
export function engineFor(slug:string):typeof wordSearch|typeof maze|null;
export function engineFor(slug:string){return slug==="word-search"||slug==="wordsearch"?wordSearch:slug==="maze"?maze:null;}
export function gridIdentity(value:unknown){return (value as {engine?:string})?.engine==="maze"?mazeIdentity(value as MazePayload):JSON.stringify((value as {grid?:unknown})?.grid??null);}
