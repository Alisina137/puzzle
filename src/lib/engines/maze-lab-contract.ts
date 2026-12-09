import {z} from "zod";import {mazeSettingsSchema} from "./maze";
export const mazeLabSchema=z.object({settings:mazeSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional(),batch:z.number().int().min(1).max(10),audience:z.enum(["Children","Teenagers","Adults","Seniors","PuzzleEnthusiasts"]),difficulty:z.enum(["Easy","Medium","Hard","Custom"])}).strict();
export type MazeLabConfig=z.infer<typeof mazeLabSchema>;
