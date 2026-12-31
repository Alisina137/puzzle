import {getServerSession} from "next-auth";
import {authOptions} from "@/lib/auth";
import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";
import {resourceSchema} from "@/lib/engines/resource-contract";
import {listPage,listSearch,pageResult} from "@/lib/list-pagination";
import {resourcePage,resourceSummaries,saveResource,ResourceError} from "@/modules/library/resource.service";
import {THEME_WORDS,themeLabels} from "@/modules/theme/word-lists";
export async function GET(req:Request){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{
  const q=new URL(req.url).searchParams,ids=q.get("ids");
  if(ids!==null){const list=[...new Set(ids.split(",").filter(Boolean))];if(list.length>20||list.some(id=>id.length>100))return Response.json({error:"Too many resource IDs"},{status:400});return Response.json({items:await resourceSummaries(s.user.id,list)});}
  const archived=q.get("archived")==="true",kind=q.get("kind")||undefined,search=listSearch(q.get("search")),page=listPage(q.get("page")),source=q.get("source")||"all";
  const result=source==="system"?pageResult([],0,page):await resourcePage(s.user.id,{archived,kind,search,sort:q.get("sort")||"updated",page});
  const system=archived||source==="mine"?[]:Object.entries(THEME_WORDS).map(([id,words])=>({id,name:themeLabels[id as keyof typeof themeLabels],count:words.length,kind:"themes",rights:true}));
  return Response.json({...result,system},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Library unavailable"},{status:503});}
}
export async function POST(req:Request){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{const p=resourceSchema.safeParse(await readBoundedJson(req));if(!p.success)return Response.json({error:"Invalid resource details"},{status:400});return Response.json(await saveResource(s.user.id,p.data),{status:201});}
 catch(e){return Response.json({error:e instanceof ResourceError?e.message:"Resource save failed"},{status:e instanceof ResourceError?e.status:e instanceof BodyLimitError?413:503});}
}
