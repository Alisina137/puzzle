import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {kakuroSettingsSchema,generateKakuro} from "@/lib/engines/kakuro";
import {subSeed} from "@/lib/engines/word-search";
import {randomBytes} from "node:crypto";
import {z} from "zod";
const schema=z.object({settings:kakuroSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict();
export async function POST(req:Request){
 const session=await getServerSession(authOptions);if(!session?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const parsed=schema.safeParse(await readBoundedJson(req));if(!parsed.success)return Response.json({error:"Invalid Kakuro settings",issues:parsed.error.issues},{status:400});
 const seed=parsed.data.seed??randomBytes(4).readInt32LE(),result=generateKakuro(parsed.data.settings,null,subSeed(seed,0,0));return Response.json({seed,...result});}
 catch(e){return Response.json({error:e instanceof BodyLimitError?e.message:"Unable to generate verified Kakuro preview"},{status:e instanceof BodyLimitError?413:503});}
}
