import {z} from "zod";
export const rightsSchema=z.object({kind:z.enum(["own","licensed","public-domain","unreviewed"]),note:z.string().trim().max(1000),attested:z.boolean()}).strict();
export const resourceSchema=z.object({kind:z.enum(["word-lists","themes"]),name:z.string().trim().min(1).max(100),description:z.string().max(500),category:z.string().max(60),tags:z.array(z.string().max(30)).max(10),locale:z.literal("en"),rights:rightsSchema,words:z.array(z.string().max(50)).max(10000),strip:z.boolean(),listIds:z.array(z.string().max(100)).max(20)}).strict();
export type ResourceInput=z.infer<typeof resourceSchema>;
export function rightsApproved(value:unknown){const p=rightsSchema.safeParse(value);return p.success&&p.data.kind!=="unreviewed"&&p.data.attested&&!!p.data.note;}
export const resourcePrefix="pfs-resource-v1:";
