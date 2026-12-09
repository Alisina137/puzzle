import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {mirrorSettingsSchema,generateMirror} from "@/lib/engines/mirror-drawing";
import {getMirrorAsset} from "@/modules/library/mirror-assets.service";
import {ResourceError} from "@/modules/library/resource.service";
import {subSeed} from "@/lib/engines/word-search";
import {randomBytes} from "node:crypto";
import {z} from "zod";
const schema=z.object({settings:mirrorSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional(),assetId:z.string().min(1).max(100).optional()}).strict();
export async function POST(req:Request){const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});try{const p=schema.safeParse(await readBoundedJson(req));if(!p.success)return Response.json({error:"Invalid Mirror Drawing settings"},{status:400});const {settings,assetId}=p.data,asset=assetId?await getMirrorAsset(s.user.id,assetId):null;if(asset&&(asset.geometry.axis!==settings.axis||asset.geometry.size!==settings.size))return Response.json({error:"Asset grid or axis does not match"},{status:400});const seed=p.data.seed??randomBytes(4).readInt32LE();return Response.json({seed,...generateMirror(settings,asset?.geometry??null,subSeed(seed,0,0))});}catch(e){return Response.json({error:e instanceof ResourceError?e.message:"Unable to generate Mirror Drawing"},{status:e instanceof ResourceError?e.status:e instanceof BodyLimitError?413:503});}}
