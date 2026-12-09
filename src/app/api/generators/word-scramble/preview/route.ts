import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {sourceSchema} from "@/lib/engines/lab-contract";
import {scrambleSettingsSchema,generateScramble} from "@/lib/engines/word-scramble";
import {subSeed} from "@/lib/engines/word-search";
import {snapshotResource,ResourceError} from "@/modules/library/resource.service";
import {z} from "zod";
import {randomBytes} from "node:crypto";
const schema=z.object({settings:scrambleSettingsSchema,source:sourceSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict();
export async function POST(req:Request){
 const session=await getServerSession(authOptions);if(!session?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{
  const parsed=schema.safeParse(await readBoundedJson(req));if(!parsed.success)return Response.json({error:"Invalid Word Scramble configuration",issues:parsed.error.issues},{status:400});
  const {settings,source}=parsed.data,snapshot=await snapshotResource(session.user.id,source);
  const seed=parsed.data.seed??randomBytes(4).readInt32LE();
  const puzzle=generateScramble(settings,snapshot.entries,subSeed(seed,0,0));
  return Response.json({seed,data:puzzle.data,answer:puzzle.answer,source:snapshot.name,rightsApproved:snapshot.approved,difficulty:puzzle.difficultyScore});
 }catch(e){return Response.json({error:e instanceof ResourceError?e.message:e instanceof BodyLimitError?e.message:e instanceof Error&&e.message.startsWith("Not enough")?e.message:"Unable to generate Word Scramble preview"},{status:e instanceof ResourceError?e.status:e instanceof BodyLimitError?413:e instanceof Error&&e.message.startsWith("Not enough")?400:503});}
}
