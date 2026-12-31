import {prisma} from "@/lib/prisma";
import {LIST_SIZE,pageResult} from "@/lib/list-pagination";
import {snapshotOf} from "@/modules/export/studio-export";
export type ProductionListKind="recipes"|"batches"|"bundles";
export async function productionPage(owner:string,kind:ProductionListKind,opts:{page:number;search:string;status:string;archived:boolean}){
 const paging={skip:(opts.page-1)*LIST_SIZE,take:LIST_SIZE,orderBy:[{updatedAt:"desc" as const},{id:"desc" as const}]};
 const contains={contains:opts.search,mode:"insensitive" as const};
 if(kind==="recipes"){
  const where={userId:owner,archived:opts.archived,...(opts.search?{name:contains}:{})};
  const [total,items]=await Promise.all([prisma.productionRecipe.count({where}),prisma.productionRecipe.findMany({where,...paging})]);
  return pageResult(items,total,opts.page);
 }
 if(kind==="batches"){
  const where={userId:owner,archived:opts.archived,...(opts.search?{name:contains}:{}),...(["active","completed","partial","failed","canceled"].includes(opts.status)?{status:opts.status}:{})};
  const [total,items]=await Promise.all([prisma.productionBatch.count({where}),prisma.productionBatch.findMany({where,...paging,include:{children:{select:{status:true}}}})]);
  return pageResult(items,total,opts.page);
 }
 const where={userId:owner,...(opts.search?{title:contains}:{}),...(["draft","queued","processing","completed","failed"].includes(opts.status)?{status:opts.status}:{})};
 const [total,items]=await Promise.all([prisma.productionBundle.count({where}),prisma.productionBundle.findMany({where,...paging})]);
 return pageResult(items,total,opts.page);
}
// Page by source export, not by file: each verified PDF can expose several files.
export async function bundleSourcePage(owner:string,page:number,search:string){
 const where={userId:owner,status:"completed",format:{in:["studio-pdf","cover-asset"]},book:{userId:owner,...(search?{title:{contains:search,mode:"insensitive" as const}}:{})}};
 const [total,rows]=await Promise.all([prisma.export.count({where}),prisma.export.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*LIST_SIZE,take:LIST_SIZE,include:{book:{select:{title:true}}}})]);
 const items=rows.flatMap(row=>{
  const s=snapshotOf(row.options);
  return row.format==="studio-pdf"&&s?s.files.map(f=>({exportId:row.id,kind:f.kind,title:s.plan.title+" · "+f.kind,bytes:f.bytes})):
   row.format==="cover-asset"?[{exportId:row.id,kind:"cover",title:row.book.title+" · "+String((row.options as {name?:string})?.name??"cover"),bytes:row.filesize??0}]:[];
 });
 return pageResult(items,total,page);
}
