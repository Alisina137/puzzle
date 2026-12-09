import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {mirrorAssetSchema} from "@/lib/engines/mirror-assets";
import {listMirrorAssets,saveMirrorAsset} from "@/modules/library/mirror-assets.service";
import {ResourceError} from "@/modules/library/resource.service";
export async function GET(){const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});try{return Response.json({items:await listMirrorAssets(s.user.id)});}catch{return Response.json({error:"Visual asset library unavailable"},{status:503});}}
export async function POST(req:Request){const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});try{const p=mirrorAssetSchema.safeParse(await readBoundedJson(req));if(!p.success)return Response.json({error:"Invalid geometry or unapproved rights",issues:p.error.issues},{status:400});return Response.json(await saveMirrorAsset(s.user.id,p.data),{status:201});}catch(e){return Response.json({error:e instanceof ResourceError?e.message:"Visual asset save failed"},{status:e instanceof ResourceError?e.status:e instanceof BodyLimitError?413:503});}}
