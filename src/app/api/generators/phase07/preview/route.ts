import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {sourceSchema} from "@/lib/engines/lab-contract";
import {crosswordSettingsSchema,generateCrossword} from "@/lib/engines/crossword";
import {secretCodeSettingsSchema,generateSecretCode} from "@/lib/engines/secret-code";
import {subSeed} from "@/lib/engines/word-search";
import {snapshotResource,ResourceError} from "@/modules/library/resource.service";
import {z} from "zod";
import {randomBytes} from "node:crypto";
const schema=z.discriminatedUnion("engine",[
 z.object({engine:z.literal("crossword"),settings:crosswordSettingsSchema,source:sourceSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict(),
 z.object({engine:z.literal("secret-code"),settings:secretCodeSettingsSchema,source:sourceSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict()
]);
export async function POST(req:Request){
 const session=await getServerSession(authOptions);
 if(!session?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{
  const parsed=schema.safeParse(await readBoundedJson(req));
  if(!parsed.success)return Response.json({error:"Invalid engine settings",issues:parsed.error.issues},{status:400});
  const config=parsed.data,snapshot=await snapshotResource(session.user.id,config.source);
  const seed=config.seed??randomBytes(4).readInt32LE();
  const result=config.engine==="crossword"?generateCrossword(config.settings,snapshot.entries,subSeed(seed,0,0)):generateSecretCode(config.settings,snapshot.entries,subSeed(seed,0,0));
  return Response.json({seed,...result,source:snapshot.name,rightsApproved:snapshot.approved});
 }catch(e){
  const known=e instanceof ResourceError||e instanceof BodyLimitError||(e instanceof Error&&(/Not enough|Could not fit/.test(e.message)));
  return Response.json({error:known?(e as Error).message:"Unable to create verified puzzle preview"},{status:e instanceof ResourceError?e.status:e instanceof BodyLimitError?413:known?400:503});
 }
}
