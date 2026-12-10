import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {withOwnedBookLock} from "@/modules/book/book-lock";
import {studioMetadata,mergeStudio,editableStatus,projectLayout} from "@/lib/project-contract";
import {coverSchema,defaultCover,wrapDimensions,confirmCalculator,type CoverSpec,type PrintProfile,type MarketingSpec} from "@/lib/cover-contract";
import {currentPlan,snapshotOf,downloadStudio,StudioExportError} from "./studio-export";
import {coverPlan,renderCover} from "@/modules/pdf/cover-render";
import {coverContent} from "./cover-content";
import {smartPlan,renderSmartCover,type CoverContent} from "@/modules/pdf/smart-cover-render";
import {choices} from "@/lib/smart-cover";
import {readArtwork} from "@/modules/library/cover-artwork.service";
async function attachArtwork(owner:string,spec:CoverSpec,content:CoverContent){if(spec.design?.artworkId)content.artwork=await readArtwork(owner,spec.design.artworkId);if(spec.design?.mode==="reference"&&spec.design.reference?.templateAssetId)content.templateArtwork=await readArtwork(owner,spec.design.reference.templateAssetId);return content;}
import {watermarkSample} from "./marketing-render";
import {classic,sizes,planSchema} from "@/lib/composer-contract";
import {digest} from "@/modules/pdf/composer";
import {rasterPage,zipFiles,pngSize,sha} from "./marketing-render";
import {randomUUID} from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {z} from "zod";
const manifestSchema=z.object({version:z.literal(1),kind:z.enum(["digital","wrap","marketing"]),name:z.enum(["front.pdf","wrap.pdf","marketing.zip","front.png"]),sha256:z.string().regex(/^[a-f0-9]{64}$/),bytes:z.number().int().positive(),spec:coverSchema,source:z.unknown()}).strict();
type Manifest=z.infer<typeof manifestSchema>;
const versionSchema=z.object({id:z.string().uuid(),savedAt:z.string().datetime(),spec:coverSchema}).strict();
function history(settings:unknown){const p=z.array(versionSchema).max(100).safeParse(studioMetadata(settings).coverVersions);return p.success?p.data:[];}
const json=(v:unknown)=>JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
async function bookFor(owner:string,id:string){const b=await prisma.book.findFirst({where:{id,userId:owner}});if(!b)throw new StudioExportError("Project unavailable",404);return b;}
function dimensions(settings:unknown):readonly [number,number]{const layout=planSchema.safeParse(studioMetadata(settings).composer);return sizes[layout.success?layout.data.size:projectLayout(settings)?.pageSize??classic.size];}
function specFor(b:{title:string;generationSettings:unknown},content?:CoverContent){const saved=coverSchema.safeParse(studioMetadata(b.generationSettings).cover);const plan=planSchema.safeParse(studioMetadata(b.generationSettings).composer);const base=saved.success?saved.data:defaultCover(b.title,plan.success?plan.data.author:"");return content&&!base.design?{...base,design:choices(content.facts)[0]}:base;}
function artifactPath(id:string,name:Manifest["name"]){if(!/^cover-[a-f0-9-]{36}$/.test(id))throw new StudioExportError("Invalid cover artifact",404);return path.resolve(process.env.STORAGE_PATH||"./storage","cover-exports",id,name);}
async function validFile(id:string,m:Manifest){try{const file=artifactPath(id,m.name),st=await fs.lstat(file);if(!st.isFile()||st.isSymbolicLink()||st.size!==m.bytes)return false;return sha(await fs.readFile(file))===m.sha256;}catch{return false;}}
function sameInterior(a:NonNullable<ReturnType<typeof snapshotOf>>["plan"],b:NonNullable<ReturnType<typeof snapshotOf>>["plan"]){return digest([a.layout,a.width,a.height,a.pages,a.answerRefs])===digest([b.layout,b.width,b.height,b.pages,b.answerRefs]);}
async function interior(owner:string,bookId:string,interiorId:string,print=false){
 const row=await prisma.export.findFirst({where:{id:interiorId,userId:owner,bookId,format:"studio-pdf",status:"completed"}}),snapshot=snapshotOf(row?.options);
 if(!row||!snapshot)throw new StudioExportError("Select a completed interior from this project");
 const current=await currentPlan(owner,bookId);if(current.plan.errors.length||!sameInterior(snapshot.plan,current.plan))throw new StudioExportError("Interior changed; create a new verified interior export");
 if(print&&(snapshot.plan.layout.purpose!=="print"||snapshot.plan.layout.answers==="separate"))throw new StudioExportError("Select a verified print interior");
 const downloaded=await downloadStudio(owner,interiorId,"interior");return {plan:snapshot.plan,pdf:downloaded.buffer,hash:sha(downloaded.buffer)};
}
export async function coverDetails(owner:string,id:string){
 const b=await bookFor(owner,id),[width,height]=dimensions(b.generationSettings),content=await coverContent(owner,id);
 const rows=await prisma.export.findMany({where:{bookId:id,userId:owner,format:{in:["cover-asset","studio-pdf"]},status:"completed"},orderBy:{createdAt:"desc"},take:100});
 const assets=await Promise.all(rows.filter(r=>r.format==="cover-asset").map(async r=>{const p=manifestSchema.safeParse(r.options);return p.success?{id:r.id,kind:p.data.kind,name:p.data.name,bytes:p.data.bytes,createdAt:r.createdAt,available:await validFile(r.id,p.data)}:null;}));
 return {revision:b.updatedAt.toISOString(),spec:specFor(b,content),history:history(b.generationSettings),facts:content.facts,variations:choices(content.facts),visualTypes:content.visuals.map(v=>v.type),width,height,editable:editableStatus(b.status),assets:assets.filter(Boolean),interiors:rows.filter(r=>r.format==="studio-pdf").flatMap(r=>{const s=snapshotOf(r.options);return s?[{id:r.id,title:s.plan.title,createdAt:r.createdAt,width:s.plan.width,height:s.plan.height,pageCount:s.plan.pages.length,purpose:s.plan.layout.purpose,pages:s.plan.pages.map((p,i)=>({number:i+1,kind:p.kind}))}]:[]})};
}
export async function saveCover(owner:string,id:string,revision:string,spec:CoverSpec){
 await bookFor(owner,id);const content=await attachArtwork(owner,spec,await coverContent(owner,id));return withOwnedBookLock(id,owner,async tx=>{const b=await tx.book.findUniqueOrThrow({where:{id}});if(b.updatedAt.toISOString()!==revision||!editableStatus(b.status))throw new StudioExportError("Project changed or locked; refresh");const [w,h]=dimensions(b.generationSettings);if(spec.design)smartPlan(spec,w,h,content);else coverPlan(spec,w,h);
 const versions=history(b.generationSettings);if(versions.length>=100)throw new StudioExportError("Cover history reached its 100-version limit; existing designs preserved.");const previous=coverSchema.safeParse(studioMetadata(b.generationSettings).cover);if(!versions.length&&previous.success)versions.push({id:randomUUID(),savedAt:b.updatedAt.toISOString(),spec:previous.data});versions.push({id:randomUUID(),savedAt:new Date().toISOString(),spec});const updated=await tx.book.update({where:{id},data:{generationSettings:json(mergeStudio(b.generationSettings,{cover:spec,coverVersions:versions})),updatedAt:new Date(Math.max(Date.now(),b.updatedAt.getTime()+1))}});return {revision:updated.updatedAt.toISOString()};});
}
export async function previewCover(owner:string,id:string,spec:CoverSpec,profile?:PrintProfile){const b=await bookFor(owner,id),content=await attachArtwork(owner,spec,await coverContent(owner,id));let [w,h]=dimensions(b.generationSettings);let wrap:ReturnType<typeof wrapDimensions>|undefined;if(profile){const src=await interior(owner,id,profile.interiorId,true);wrap=wrapDimensions(src.plan.width,src.plan.height,src.plan.pages.length,profile.paper);confirmCalculator(wrap,profile);w=wrap.width;h=wrap.height;}const pdf=spec.design?await renderSmartCover(spec,w,h,content,wrap):await renderCover(spec,w,h,wrap);const png=await rasterPage(pdf,1,1200);return {width:w,height:h,previewPng:png.toString("base64"),facts:content.facts,visualTypes:content.visuals.map(v=>v.type)};}
export async function createCoverAsset(owner:string,id:string,revision:string,kind:"digital"|"wrap"|"marketing",profile?:PrintProfile,marketing?:MarketingSpec,image=false){
 const b=await bookFor(owner,id);if(b.updatedAt.toISOString()!==revision||!editableStatus(b.status))throw new StudioExportError("Project changed or locked; refresh");
 const content=await coverContent(owner,id),spec=specFor(b,content);await attachArtwork(owner,spec,content);if(content.templateArtwork&&!spec.design?.reference?.templateReviewed)throw new StudioExportError("Review the actual reference-template preview and confirm that all previous text and identifiers are removed before export.");const render=(w:number,h:number,wrap?:ReturnType<typeof wrapDimensions>)=>spec.design?renderSmartCover(spec,w,h,content,wrap):renderCover(spec,w,h,wrap);let buffer:Buffer,name:Manifest["name"],source:unknown={revision,facts:content.facts,visualVersions:content.visuals.map(v=>v.block.versionId)};
 if(kind==="wrap"){if(!profile)throw new StudioExportError("Select print profile");const src=await interior(owner,id,profile.interiorId,true),d=wrapDimensions(src.plan.width,src.plan.height,src.plan.pages.length,profile.paper);confirmCalculator(d,profile);buffer=await render(d.width,d.height,d);name="wrap.pdf";source={revision,profile,dimensions:d,interiorHash:src.hash};}
 else if(kind==="marketing"){if(!marketing)throw new StudioExportError("Choose sample pages");const src=await interior(owner,id,marketing.interiorId);if(marketing.pages.some(n=>src.plan.pages[n-1]?.kind!=="puzzles"))throw new StudioExportError("Choose actual puzzle pages, not answer pages or missing pages");
 const front=await render(src.plan.width,src.plan.height),files=[{name:"front.png",buffer:await rasterPage(front,1,marketing.longEdge)}];for(const n of marketing.pages){const png=await rasterPage(src.pdf,n,marketing.longEdge);files.push({name:"sample-"+n+".png",buffer:marketing.watermark?await watermarkSample(png,marketing.longEdge):png});}
 const manifest={version:1,interiorId:marketing.interiorId,interiorHash:src.hash,revision,watermark:marketing.watermark,files:files.map(f=>({name:f.name,bytes:f.buffer.length,sha256:sha(f.buffer),...pngSize(f.buffer)}))};
 buffer=zipFiles([...files,{name:"manifest.json",buffer:Buffer.from(JSON.stringify(manifest,null,2))}]);name="marketing.zip";source={revision,marketing,interiorHash:src.hash};}
 else{const [w,h]=dimensions(b.generationSettings),pdf=await render(w,h);buffer=image?await rasterPage(pdf,1,1800):pdf;name=image?"front.png":"front.pdf";}
 const aid="cover-"+randomUUID(),m:Manifest={version:1,kind,name,spec,source,bytes:buffer.length,sha256:sha(buffer)},target=artifactPath(aid,name);
 try{await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target+".tmp",buffer,{flag:"wx"});await fs.rename(target+".tmp",target);
 if(!await validFile(aid,m))throw Error("Artifact failed integrity checks");
 await withOwnedBookLock(id,owner,async tx=>{const current=await tx.book.findUniqueOrThrow({where:{id}});if(current.updatedAt.toISOString()!==revision||!editableStatus(current.status))throw new StudioExportError("Project changed during export; retry");await tx.export.create({data:{id:aid,bookId:id,userId:owner,format:"cover-asset",status:"completed",preflightPassed:true,filesize:buffer.length,completedAt:new Date(),options:json(m),url:"/api/projects/"+id+"/cover/"+aid}});});
 return {id:aid,name};
 }catch(e){await fs.unlink(target+".tmp").catch(()=>{});await fs.unlink(target).catch(()=>{});throw e;}
}
export async function downloadCover(owner:string,id:string,assetId:string){const row=await prisma.export.findFirst({where:{id:assetId,bookId:id,userId:owner,book:{userId:owner},format:"cover-asset",status:"completed"}}),p=manifestSchema.safeParse(row?.options);if(!p.success||!await validFile(assetId,p.data))throw new StudioExportError("Cover artifact unavailable",404);const buffer=await fs.readFile(artifactPath(assetId,p.data.name));if(sha(buffer)!==p.data.sha256)throw new StudioExportError("Artifact changed",409);return {buffer,name:p.data.name};}
