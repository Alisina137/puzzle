import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {sudokuSettingsSchema,generateSudoku} from "@/lib/engines/sudoku";
import {subSeed} from "@/lib/engines/word-search";
import {z} from "zod";
import {randomBytes} from "node:crypto";
const schema=z.object({settings:sudokuSettingsSchema,seed:z.number().int().min(-2147483648).max(2147483647).optional()}).strict();
export async function POST(req:Request){
 const session=await getServerSession(authOptions);
 if(!session?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{
  const parsed=schema.safeParse(await readBoundedJson(req));
  if(!parsed.success)return Response.json({error:"Invalid Sudoku settings",issues:parsed.error.issues},{status:400});
  const seed=parsed.data.seed??randomBytes(4).readInt32LE(),puzzle=generateSudoku(parsed.data.settings,null,subSeed(seed,0,0));
  return Response.json({seed,...puzzle});
 }catch(e){
  const invalid=e instanceof BodyLimitError||e instanceof Error&&/Invalid Sudoku|Sudoku generator validation failed/.test(e.message);
  return Response.json({error:invalid?(e as Error).message:"Sudoku preview unavailable"},{status:e instanceof BodyLimitError?413:invalid?400:503});
 }
}
