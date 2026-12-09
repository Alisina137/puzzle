import {z} from "zod";
import {mazeSettingsSchema} from "./engines/maze";
import {planSchema} from "./composer-contract";
import {settingsSchema} from "./engines/word-search";
import {sourceSchema} from "./engines/lab-contract";
export const activeStatuses=["pending","generating","cancel-requested","exporting"];
export const editableStatus=(status:string)=>!activeStatuses.includes(status)&&status!=="archived";
export const layoutSchema=z.object({pageSize:z.enum(["A4","Letter"]),solutionPlacement:z.enum(["back","after"])});
export const projectInput=z.object({title:z.string().trim().min(1).max(120),theme:z.enum(["animals","space","travel","food","sports"]),targetAudience:z.enum(["Children","Teenagers","Adults","Seniors","PuzzleEnthusiasts"]),difficultyLevel:z.enum(["Easy","Medium","Hard","Expert"]),puzzleCount:z.number().int().min(1).max(300),productType:z.enum(["book","worksheet"]),layout:layoutSchema,composer:planSchema.optional(),maze:z.object({settings:mazeSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict().optional(),engine:z.object({settings:settingsSchema,source:sourceSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict().optional()}).strict().refine(p=>!p.maze||!p.engine,"Choose one engine per project").refine(p=>p.productType!=="worksheet"||p.puzzleCount<=10,"Worksheets support 1–10 puzzles");
export type ProjectInput=z.infer<typeof projectInput>;
export type ProjectLayout=z.infer<typeof layoutSchema>;
export function objectValue(value:unknown):Record<string,unknown>{return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};}
export function studioMetadata(value:unknown){return objectValue(objectValue(value)._studio);}
export function projectLayout(value:unknown):ProjectLayout|null{const p=layoutSchema.safeParse(studioMetadata(value).layout);return p.success?p.data:null;}
export function mergeStudio(value:unknown,patch:Record<string,unknown>){return {...objectValue(value),_studio:{...studioMetadata(value),...patch}};}
export function projectStatus(status:string){return status==="archived"?"Archived":status==="draft"?"Draft":status==="pending"?"Queued":status==="generating"?"Generating":status==="cancel-requested"?"Cancel requested":status==="canceled"?"Canceled":status==="failed"?"Needs review":status==="ready"||status==="exported"?"Ready":status;}

export function isMazeProject(value:unknown){return studioMetadata(value).maze!==undefined;}
