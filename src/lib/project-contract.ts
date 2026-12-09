import {mixSchema,mixTotal} from "./mixed-book";
import {oddSettingsSchema} from "./engines/odd-one-out";
import {mirrorSettingsSchema} from "./engines/mirror-drawing";
import {z} from "zod";
import {planSchema} from "./composer-contract";
import {nonogramSettingsSchema} from "./engines/nonogram";
import {kakuroSettingsSchema} from "./engines/kakuro";
import {sudokuSettingsSchema} from "./engines/sudoku";
import {crosswordSettingsSchema} from "./engines/crossword";
import {secretCodeSettingsSchema} from "./engines/secret-code";
import {scrambleSettingsSchema} from "./engines/word-scramble";
import {mazeSettingsSchema} from "./engines/maze";
import {settingsSchema} from "./engines/word-search";
import {sourceSchema} from "./engines/lab-contract";
export const activeStatuses=["pending","generating","cancel-requested","exporting"];
export const editableStatus=(status:string)=>!activeStatuses.includes(status)&&status!=="archived";
export const layoutSchema=z.object({pageSize:z.enum(["A4","Letter"]),solutionPlacement:z.enum(["back","after"])});
export const projectInput=z.object({title:z.string().trim().min(1).max(120),theme:z.enum(["animals","space","travel","food","sports"]),targetAudience:z.enum(["Children","Teenagers","Adults","Seniors","PuzzleEnthusiasts"]),difficultyLevel:z.enum(["Easy","Medium","Hard","Expert"]),puzzleCount:z.number().int().min(1).max(300),productType:z.enum(["book","worksheet"]),layout:layoutSchema,composer:planSchema.optional(),mix:mixSchema.optional(),engine:z.union([z.object({type:z.literal("odd-one-out"),settings:oddSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),z.object({type:z.literal("mirror-drawing"),settings:mirrorSettingsSchema,assetId:z.string().min(1).max(100).optional(),seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),z.object({type:z.literal("nonogram"),settings:nonogramSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),z.object({type:z.literal("kakuro"),settings:kakuroSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),z.object({type:z.literal("sudoku"),settings:sudokuSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),z.object({type:z.literal("crossword"),settings:crosswordSettingsSchema,source:sourceSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),z.object({type:z.literal("secret-code"),settings:secretCodeSettingsSchema,source:sourceSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),z.object({type:z.literal("word-scramble"),settings:scrambleSettingsSchema,source:sourceSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),z.object({type:z.literal("maze"),settings:mazeSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),z.object({type:z.literal("word-search").optional(),settings:settingsSchema,source:sourceSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict()]).optional()}).strict().refine(p=>p.productType!=="worksheet"||p.puzzleCount<=10,"Worksheets support 1–10 puzzles").refine(p=>!p.mix||(!p.engine&&mixTotal(p.mix)===p.puzzleCount),"Mixed projects require exact section counts and no single-engine recipe");
export type ProjectInput=z.infer<typeof projectInput>;
export type ProjectLayout=z.infer<typeof layoutSchema>;
export function objectValue(value:unknown):Record<string,unknown>{return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};}
export function studioMetadata(value:unknown){return objectValue(objectValue(value)._studio);}
export function projectLayout(value:unknown):ProjectLayout|null{const p=layoutSchema.safeParse(studioMetadata(value).layout);return p.success?p.data:null;}
export function mergeStudio(value:unknown,patch:Record<string,unknown>){return {...objectValue(value),_studio:{...studioMetadata(value),...patch}};}
export function projectStatus(status:string){return status==="archived"?"Archived":status==="draft"?"Draft":status==="pending"?"Queued":status==="generating"?"Generating":status==="cancel-requested"?"Cancel requested":status==="canceled"?"Canceled":status==="failed"?"Needs review":status==="ready"||status==="exported"?"Ready":status;}
