import {z} from "zod";
import {geometrySchema} from "./mirror-drawing";
import {rightsSchema,rightsApproved} from "./resource-contract";
export const mirrorAssetSchema=z.object({name:z.string().trim().min(1).max(100),geometry:geometrySchema,rights:rightsSchema}).strict().refine(x=>rightsApproved(x.rights),"Record and attest ownership, license or public-domain rights");
export type MirrorAssetInput=z.infer<typeof mirrorAssetSchema>;
export const mirrorAssetPrefix="pfs-mirror-asset-v1:";
