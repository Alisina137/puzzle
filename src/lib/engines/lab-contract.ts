import {z} from "zod";import {settingsSchema} from "./word-search";import {rightsSchema} from "./resource-contract";
export const sourceSchema=z.object({type:z.enum(["system","resource","paste"]),id:z.string().max(100).optional(),words:z.array(z.string().max(50)).max(10000).optional(),strip:z.boolean().optional(),rights:rightsSchema.optional()}).strict();
export const labConfigSchema=z.object({settings:settingsSchema,source:sourceSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional(),batch:z.number().int().min(1).max(10),audience:z.enum(["Children","Teenagers","Adults","Seniors","PuzzleEnthusiasts"]),difficulty:z.enum(["Easy","Medium","Hard","Custom"])}).strict();
export type LabConfig=z.infer<typeof labConfigSchema>;
