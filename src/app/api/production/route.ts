import {productionPage,bundleSourcePage} from "@/modules/production/production-list";import {listPage,listSearch} from "@/lib/list-pagination";
import {getServerSession} from "next-auth";import {authOptions} from "@/lib/auth";import {readBoundedJson,BodyLimitError} from "@/lib/bounded-body";import {recipeSchema,bundleSchema,keySchema} from "@/lib/production-contract";import {recipes,recipe,saveRecipe,archiveRecipe,batches,batchDetails,startBatch,cancelRemaining,retryChild,archiveBatch,ProductionError} from "@/modules/production/production.service";import {listBundleSources,listBundles,bundle,saveBundle,queueBundle,deleteDraft} from "@/modules/production/bundle.service";import {StudioExportError} from "@/modules/export/studio-export";import {ResourceError} from "@/modules/library/resource.service";import {z} from "zod";
const id=z.string().min(1).max(100),revision=z.string().datetime();
const action=z.discriminatedUnion("action",[
 z.object({action:z.literal("saveRecipe"),config:recipeSchema,key:keySchema,id:id.optional(),revision:revision.optional()}).strict(),
 z.object({action:z.literal("archiveRecipe"),id}).strict(),
 z.object({action:z.literal("run"),id,key:keySchema,revision}).strict(),
 z.object({action:z.literal("cancel"),id}).strict(),
 z.object({action:z.literal("retry"),id,childId:id}).strict(),
 z.object({action:z.literal("archiveBatch"),id}).strict(),
 z.object({action:z.literal("saveBundle"),config:bundleSchema,key:keySchema,id:id.optional(),revision:revision.optional()}).strict(),
 z.object({action:z.literal("queueBundle"),id}).strict(),
 z.object({action:z.literal("deleteBundle"),id}).strict()
]);
const fail=(e:unknown)=>Response.json({error:e instanceof ProductionError||e instanceof StudioExportError||e instanceof ResourceError||e instanceof BodyLimitError?e.message:"Production operation unavailable; retry."},{status:e instanceof ProductionError||e instanceof StudioExportError||e instanceof ResourceError?e.status:e instanceof BodyLimitError?413:503});
export async function GET(r:Request){
 const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});
 try{
  const q=new URL(r.url).searchParams,kind=q.get("kind"),id=q.get("id"),owner=s.user.id;
  if(kind==="recipe"&&id)return Response.json(await recipe(owner,id));
  if(kind==="batch"&&id)return Response.json(await batchDetails(owner,id));
  if(kind==="bundle"&&id)return Response.json(await bundle(owner,id));
  const page=listPage(q.get("page")),search=listSearch(q.get("search"));
  if(kind==="sources")return Response.json(await bundleSourcePage(owner,page,search));
  if(kind==="recipes"||kind==="batches"||kind==="bundles")return Response.json(await productionPage(owner,kind,{page,search,status:q.get("status")||"",archived:q.get("archived")==="true"}));
  // Compatibility summary; pagination metadata makes the bounds explicit.
  const [r1,b1,s1]=await Promise.all([productionPage(owner,"recipes",{page:1,search:"",status:"",archived:false}),productionPage(owner,"batches",{page:1,search:"",status:"",archived:false}),productionPage(owner,"bundles",{page:1,search:"",status:"",archived:false})]);
  return Response.json({recipes:r1.items,batches:b1.items,bundles:s1.items,totals:{recipes:r1.total,batches:b1.total,bundles:s1.total}});
 }catch(e){return fail(e);}
}
export async function POST(r:Request){const s=await getServerSession(authOptions);if(!s?.user?.id)return Response.json({error:"Unauthorized"},{status:401});try{const p=action.safeParse(await readBoundedJson(r));if(!p.success)return Response.json({error:"Invalid production settings",issues:p.error.issues},{status:400});const a=p.data,owner=s.user.id;switch(a.action){case "saveRecipe":return Response.json(await saveRecipe(owner,a.config,a.key,a.id,a.revision),{status:201});case "archiveRecipe":await archiveRecipe(owner,a.id);return Response.json({ok:true});case "run":return Response.json(await startBatch(owner,a.id,a.key,a.revision),{status:201});case "cancel":return Response.json(await cancelRemaining(owner,a.id));case "retry":return Response.json(await retryChild(owner,a.id,a.childId));case "archiveBatch":await archiveBatch(owner,a.id);return Response.json({ok:true});case "saveBundle":return Response.json(await saveBundle(owner,a.config,a.key,a.id,a.revision),{status:201});case "queueBundle":return Response.json(await queueBundle(owner,a.id));case "deleteBundle":await deleteDraft(owner,a.id);return Response.json({ok:true});}}catch(e){return fail(e);}}
