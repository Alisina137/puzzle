import {generateMaze,mazePreset,validateMaze} from "./maze";
import {generateWordSearch,validateStandard,preset,type WordSearchSettings,type Entry,type WordSearchPayload,type WordSearchAnswer} from "./word-search";
export interface Engine<C,P,A,R>{slug:string;version:number;label:string;category:string;instructions:string;defaults:(difficulty:string)=>C;generate:(config:C,resource:R,seed:number)=>{data:P;answer:A;difficultyScore:{score:number;label:string;breakdown:object};qualityScore:number};validate:(data:P,answer:A)=>string[];}
const wordSearch={slug:"word-search",version:1,label:"Word Search",category:"Word",instructions:"Find every listed word along an allowed straight direction without wrapping.",defaults:preset,generate:generateWordSearch,validate:validateStandard} satisfies Engine<WordSearchSettings,WordSearchPayload,WordSearchAnswer,Entry[]>;
export const engineRegistry={"word-search":wordSearch,"maze":{slug:"maze",version:1,label:"Maze",category:"Logic",instructions:"Trace one continuous path from the entrance to the exit.",defaults:mazePreset,generate:generateMaze,validate:validateMaze}} as const;
export function engineFor(slug:string){return slug==="word-search"||slug==="wordsearch"?wordSearch:slug==="maze"?engineRegistry.maze:null;}
export function gridIdentity(value:unknown){return JSON.stringify((value as {grid?:unknown})?.grid??null);}
