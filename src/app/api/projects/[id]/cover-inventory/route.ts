import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {listPage} from "@/lib/list-pagination";
import {coverInventory} from "@/modules/export/cover.service";
import {StudioExportError} from "@/modules/export/studio-export";
export async function GET(req:Request,{params}:{params:Promise<{id:string}>}){
 const s=await getServerSession(authOptions);
 if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 const q=new URL(req.url).searchParams,kind=q.get("kind");
 if(kind!=="sources"&&kind!=="artifacts")return Response.json({error:"Invalid inventory type"},{status:400});
 try{return Response.json(await coverInventory(s.user.id,(await params).id,kind,listPage(q.get("page"))),{headers:{"Cache-Control":"private, no-store"}});}
 catch(e){return Response.json({error:e instanceof StudioExportError?e.message:"Cover inventory unavailable; retry."},{status:e instanceof StudioExportError?e.status:503});}
}
