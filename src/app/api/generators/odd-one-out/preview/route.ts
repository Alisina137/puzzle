import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {oddSettingsSchema,generateOdd} from "@/lib/engines/odd-one-out";
import {subSeed} from "@/lib/engines/word-search";
import {randomBytes} from "node:crypto";
import {z} from "zod";
const schema=z.object({settings:oddSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict();
export async function POST(req:Request){const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});try{const p=schema.safeParse(await readBoundedJson(req));if(!p.success)return Response.json({error:"Invalid Odd One Out settings"},{status:400});const seed=p.data.seed??randomBytes(4).readInt32LE();return Response.json({seed,...generateOdd(p.data.settings,null,subSeed(seed,0,0))});}catch(e){return Response.json({error:e instanceof BodyLimitError?e.message:"Unable to generate verified comparison rows"},{status:e instanceof BodyLimitError?413:503});}}
