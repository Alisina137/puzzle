import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {withOwnedBookLock} from "./book-lock";
import {ProjectConflict,ProjectMissing,ProjectRevisionConflict} from "./project.service";
import {editableStatus,mergeStudio,studioMetadata,type ProjectLayout} from "@/lib/project-contract";
import {exactPermutation,validatePuzzleContent,isCompleteBook,puzzleContentIdentity} from "@/lib/book-integrity";
export async function editProject(owner:string,id:string,input:{revision:string;title?:string;layout?:ProjectLayout;order?:string[];add?:number;remove?:string[]}){
 if(!await prisma.book.findFirst({where:{id,userId:owner},select:{id:true}}))throw new ProjectMissing("Project unavailable");
 return withOwnedBookLock(id,owner,async tx=>{
  const book=await tx.book.findUniqueOrThrow({where:{id}});
  if(book.updatedAt.toISOString()!==input.revision)throw new ProjectRevisionConflict("Project changed. Reload before saving.");
  if(!editableStatus(book.status)||await tx.generationJob.count({where:{bookId:id,status:{in:["queued","running","cancel-requested"]}}}))throw new ProjectConflict("Project is read-only during active work or archive");
  const links=await tx.bookPuzzle.findMany({where:{bookId:id},include:{puzzleVersion:true,solution:true},orderBy:{position:"asc"}});
  const ids=links.map(p=>p.id);
  let order=input.order??ids,count=book.puzzleCount,status=book.status;
  if(input.order&&!exactPermutation(ids,order))throw new ProjectConflict("Order must contain every puzzle once");
  if(input.add){
    const limit=studioMetadata(book.generationSettings).productType==="worksheet"?10:300;
    count=Math.max(count,ids.length)+input.add;
    if(count>limit)throw new ProjectConflict("Project puzzle limit exceeded");
    status="draft";
  }
  if(input.remove){
    if(new Set(input.remove).size!==input.remove.length||input.remove.some(p=>!ids.includes(p)))throw new ProjectConflict("Selection changed; reload");
    count=Math.max(1,count-input.remove.length);
    order=ids.filter(p=>!input.remove!.includes(p));
    await tx.bookPuzzle.deleteMany({where:{bookId:id,id:{in:input.remove}}});
    await tx.regenerationRequest.updateMany({where:{bookId:id,status:"candidate",OR:input.remove.map(p=>({reason:{startsWith:"studio:"+p+":"}}))},data:{status:"discarded",processedAt:new Date()}});
    const remaining=links.filter(p=>order.includes(p.id));
    const invalid=remaining.filter(p=>p.puzzleId!==p.puzzleVersion.puzzleId||p.solution?.isValid===false||validatePuzzleContent(p.puzzleVersion.data,p.solution?.data).length).length+remaining.length-new Set(remaining.map(p=>puzzleContentIdentity(p.puzzleVersion.data))).size;
    status=isCompleteBook(count,remaining.length,invalid)?"ready":"draft";
  }
  if(input.order||input.remove){
    // Two-pass numbering prevents transient unique-constraint violations.
    const offset=Math.max(0,...links.flatMap(p=>[p.position,p.displayNumber]))+links.length+1;
    for(let i=0;i<order.length;i++)await tx.bookPuzzle.update({where:{id:order[i]},data:{position:offset+i,displayNumber:offset+i+1}});
    for(let i=0;i<order.length;i++)await tx.bookPuzzle.update({where:{id:order[i]},data:{position:i,displayNumber:i+1}});
  }
  const updated=await tx.book.update({where:{id},data:{title:input.title??book.title,puzzleCount:count,status,generationSettings:mergeStudio(book.generationSettings,input.layout?{layout:input.layout}:{}) as Prisma.InputJsonValue,updatedAt:new Date(Math.max(Date.now(),book.updatedAt.getTime()+1))}});
  return {id,updatedAt:updated.updatedAt,title:updated.title,status,count,generationSettings:updated.generationSettings,order};
 });
}
export async function bulkProjectState(owner:string,action:"archive"|"restore",items:{id:string;revision:string}[]){
 const ordered=[...items].sort((a,b)=>a.id.localeCompare(b.id));
 if(new Set(ordered.map(x=>x.id)).size!==ordered.length)throw new ProjectConflict("Duplicate selection");
 return prisma.$transaction(async tx=>{
   for(const item of ordered){
     const rows=await tx.$queryRaw<{id:string}[]>`SELECT id FROM books WHERE id = ${item.id} AND "userId" = ${owner} FOR UPDATE`;
     if(!rows.length)throw new ProjectMissing("Project unavailable");
     const b=await tx.book.findUniqueOrThrow({where:{id:item.id}});
     if(b.updatedAt.toISOString()!==item.revision)throw new ProjectConflict("Selection changed; reload");
     if(await tx.generationJob.count({where:{bookId:b.id,status:{in:["queued","running","cancel-requested"]}}})||["pending","generating","exporting","cancel-requested"].includes(b.status))throw new ProjectConflict("Selection contains active work");
     if(action==="archive"){if(b.status!=="archived")await tx.book.update({where:{id:b.id},data:{status:"archived",generationSettings:mergeStudio(b.generationSettings,{previousStatus:b.status}) as Prisma.InputJsonValue}});}
     else{if(b.status!=="archived")throw new ProjectConflict("Selection contains a nonarchived project");const prev=studioMetadata(b.generationSettings).previousStatus;await tx.book.update({where:{id:b.id},data:{status:typeof prev==="string"&&["draft","ready","exported","failed","canceled"].includes(prev)?prev:"failed"}});}
   }
   return {count:ordered.length};
 },{maxWait:10000,timeout:30000});
}
