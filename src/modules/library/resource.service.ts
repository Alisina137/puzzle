import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {LIST_SIZE,pageResult} from "@/lib/list-pagination";
import {randomUUID} from "node:crypto";
import {resourcePrefix,resourceSchema,rightsApproved,type ResourceInput} from "@/lib/engines/resource-contract";
import {normalizeEntries,type Entry} from "@/lib/engines/word-search";
import {THEME_WORDS,themeLabels} from "@/modules/theme/word-lists";
export class ResourceError extends Error{constructor(message:string,public status=400){super(message)}}
type Meta={input:ResourceInput;root:string;revision:number;archived:boolean;date:string};
function decode(description:string|null):Meta|null{if(!description?.startsWith(resourcePrefix))return null;try{const m=JSON.parse(description.slice(resourcePrefix.length));if(!resourceSchema.safeParse(m.input).success||typeof m.root!=="string"||!Number.isInteger(m.revision))return null;return m;}catch{return null}}
type ResourceSummary={id:string;root:string;revision:number;kind:ResourceInput["kind"];name:string;description:string;category:string;locale:string;date:string;count:number;rights:boolean;archived:boolean};
type SummaryRow={id:string;description:string|null;count:number};
function summary(row:SummaryRow):ResourceSummary|null{
 const m=decode(row.description);if(!m)return null;
 return {id:row.id,root:m.root,revision:m.revision,kind:m.input.kind,name:m.input.name,description:m.input.description,category:m.input.category,locale:m.input.locale,date:m.date,count:row.count,rights:rightsApproved(m.input.rights),archived:m.archived};
}
// Legacy revisions are immutable JSON in description. Scan bounded metadata
// batches, not full word arrays, then choose the newest revision per root.
export async function listResources(owner:string,archived=false){
 const latest=new Map<string,ResourceSummary>();let cursor="";
 for(;;){
  const rows=await prisma.$queryRaw<SummaryRow[]>`SELECT id,description,cardinality(words) AS count FROM custom_word_lists
    WHERE "userId"=${owner} AND starts_with(description,${resourcePrefix}) AND id>${cursor}
    ORDER BY id ASC LIMIT 20`;
  for(const row of rows){const item=summary(row);if(item&&(!latest.has(item.root)||latest.get(item.root)!.revision<item.revision))latest.set(item.root,item);}
  if(rows.length<20)break;cursor=rows[rows.length-1].id;
 }
 return [...latest.values()].filter(r=>r.archived===archived);
}
export async function resourcePage(owner:string,opts:{archived:boolean;kind?:string;search:string;sort:string;page:number}){
 const all=await listResources(owner,opts.archived);
 const filtered=all.filter(r=>(!opts.kind||r.kind===opts.kind)&&r.name.toLowerCase().includes(opts.search.toLowerCase()));
 filtered.sort((a,b)=>(opts.sort==="name"?a.name.localeCompare(b.name):b.date.localeCompare(a.date))||a.id.localeCompare(b.id));
 return pageResult(filtered.slice((opts.page-1)*LIST_SIZE,opts.page*LIST_SIZE),filtered.length,opts.page);
}
export async function resourceSummaries(owner:string,ids:string[]){
 if(!ids.length)return [];
 const rows=await prisma.$queryRaw<SummaryRow[]>`SELECT id,description,cardinality(words) AS count FROM custom_word_lists
  WHERE "userId"=${owner} AND id IN (${Prisma.join(ids)})`;
 return rows.map(summary).filter((r):r is ResourceSummary=>!!r);
}
export async function getResource(owner:string,id:string){const row=await prisma.customWordList.findFirst({where:{id,userId:owner}});const meta=decode(row?.description??null);if(!row||!meta)throw new ResourceError("Resource unavailable",404);return {id:row.id,...meta,words:row.words};}
export async function saveResource(owner:string,input:ResourceInput,previous?:string,archive=false){
 const normalized=normalizeEntries(input.words,input.strip);
 if(input.kind==="word-lists"&&(!normalized.entries.length||normalized.rejected.length||normalized.duplicates.length))throw new ResourceError("Review rejected or duplicate entries before saving");
 if(input.kind==="themes"&&!input.listIds.length)throw new ResourceError("Attach at least one word list");
 const linked:Entry[]=[];let approved=rightsApproved(input.rights);
 if(input.kind==="themes")for(const id of [...new Set(input.listIds)]){const r=await getResource(owner,id);if(r.archived||r.input.kind!=="word-lists")throw new ResourceError("Attached word list unavailable");linked.push(...normalizeEntries(r.input.words,r.input.strip).entries);approved=approved&&rightsApproved(r.input.rights);}
 if(input.kind==="themes"&&linked.length>10000)throw new ResourceError("Theme exceeds 10,000 attached entries");
 const entries=input.kind==="themes"?[...new Map(linked.map(e=>[e.normalized,e])).values()]:normalized.entries;
 return prisma.$transaction(async tx=>{
 await tx.$queryRaw`SELECT id FROM users WHERE id=${owner} FOR UPDATE`;
 let root:string=randomUUID(),revision=1;
 if(previous){const row=await tx.customWordList.findFirst({where:{id:previous,userId:owner}});const old=decode(row?.description??null);if(!old)throw new ResourceError("Resource unavailable",404);const all=await tx.customWordList.findMany({where:{userId:owner,description:{startsWith:resourcePrefix}},select:{description:true}});if(all.some(r=>{const m=decode(r.description);return m?.root===old.root&&m.revision>old.revision}))throw new ResourceError("Resource changed; reopen latest revision",409);if(old.input.kind!==input.kind)throw new ResourceError("Cannot change resource kind");root=old.root;revision=old.revision+1;}
 const meta:Meta={input:{...input,rights:approved?input.rights:{...input.rights,attested:false}},root,revision,archived:archive,date:new Date().toISOString()};
 const row=await tx.customWordList.create({data:{userId:owner,name:input.name,description:resourcePrefix+JSON.stringify(meta),words:entries.map(e=>e.normalized),isPublic:false}});
 return {id:row.id,...meta,count:entries.length};
 },{timeout:30000});
}
export async function snapshotResource(owner:string,source:{type:"system"|"resource"|"paste";id?:string;words?:string[];strip?:boolean;rights?:unknown}){
 if(source.type==="system"){const key=source.id as keyof typeof THEME_WORDS;if(!Object.prototype.hasOwnProperty.call(THEME_WORDS,key))throw new ResourceError("Unknown built-in theme");return {name:themeLabels[key],id:key,revision:1,entries:normalizeEntries(THEME_WORDS[key]).entries,approved:true,rights:{kind:"legacy-system",note:"Existing built-in vocabulary",date:"legacy"},source:"system"};}
 if(source.type==="resource"){const r=await getResource(owner,source.id||"");const latest=await listResources(owner);if(!latest.some(x=>x.id===r.id))throw new ResourceError("Select the current active resource revision",409);return {name:r.input.name,id:r.id,revision:r.revision,entries:r.input.kind==="word-lists"?normalizeEntries(r.input.words,r.input.strip).entries:r.words.map(w=>({display:w,normalized:w})),approved:rightsApproved(r.input.rights),rights:{...r.input.rights,date:r.date},source:"resource"};}
 const n=normalizeEntries(source.words||[],source.strip);if(n.rejected.length||n.duplicates.length||!n.entries.length)throw new ResourceError("Review pasted entries: remove rejected and duplicate words");return {name:"Pasted words",id:"paste",revision:1,entries:n.entries,approved:rightsApproved(source.rights),rights:source.rights??null,source:"paste"};
}
