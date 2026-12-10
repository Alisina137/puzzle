import {prisma} from "@/lib/prisma";
import {classic,planSchema} from "@/lib/composer-contract";
import {studioMetadata,objectValue} from "@/lib/project-contract";
import {readSource} from "@/modules/pdf/composer-source";
import {compose} from "@/modules/pdf/composer";
import {puzzleContentIdentity,validatePuzzleContent} from "@/lib/book-integrity";
import type {CoverContent,CoverVisual} from "@/modules/pdf/smart-cover-render";
import {mixedIntegrity} from "@/lib/mixed-book";
import type {CoverFacts} from "@/lib/smart-cover";
export async function coverContent(owner:string,id:string,numbers?:number[]):Promise<CoverContent>{
 const b=await prisma.book.findFirst({where:{id,userId:owner}}),source=await readSource(id,owner);if(!b||!source)throw Error("Project unavailable");
 const engine=objectValue(studioMetadata(b.generationSettings).engine),type=typeof engine.type==="string"?engine.type:"word-search";
 const layout=planSchema.safeParse(studioMetadata(b.generationSettings).composer),l=layout.success?layout.data:classic;
 const valid=source.slots.filter(s=>s.valid&&s.puzzleId===s.versionPuzzleId&&validatePuzzleContent(s.data,s.answer).length===0);
 const identities=new Set(valid.map(s=>puzzleContentIdentity(s.data)));const integrity=identities.size===valid.length&&source.slots.every((s,i)=>s.number===i+1)&&(!source.mix||mixedIntegrity(source.mix,source.slots.map(s=>s.data))===0);const verified=integrity&&source.rights&&source.count>0&&valid.length===source.count&&source.slots.length===source.count&&["ready","exported"].includes(source.status);
 const settings=valid.map(s=>{const d=objectValue(s.data),q=objectValue(d.settings),grid=Array.isArray(d.grid)?d.grid:[];if(type==="word-scramble")return Array.isArray(d.items)?d.items.length+" words":"";if(type==="secret-code")return "Number cipher";if(type==="odd-one-out")return Number.isInteger(q.choices)?q.choices+" choices":"";if(type==="maze")return q.rows&&q.columns?q.rows+" × "+q.columns:"";if(Number.isInteger(q.size))return q.size+" × "+q.size;if(grid.length&&Array.isArray(grid[0]))return grid.length+" × "+grid[0].length;return "";});
 const specification=type==="mixed"?new Set(valid.map(s=>objectValue(s.data).engine??s.type)).size+" types":settings.length&&settings.every(x=>x===settings[0])?settings[0]:"";
 const facts:CoverFacts={audience:b.targetAudience??"Adults",difficulty:type==="mixed"?"Mixed difficulty":b.difficultyLevel??"",theme:b.theme,type,count:valid.length,specification,solutions:verified&&l.answers!=="none",largePrint:verified&&l.largePrint,verified};
 const requested=numbers?.length?numbers.map(n=>valid.find(s=>s.number===n)):null;if(requested?.some(s=>!s))throw Error("Selected cover puzzle is no longer valid; refresh.");const samples=requested?requested.filter((s):s is NonNullable<typeof s>=>!!s):type==="mixed"?[...new Map(valid.map(s=>[objectValue(s.data).engine??s.type,s])).values()].slice(0,4):valid.slice(0,1),visuals:CoverVisual[]=[];
 if(source.rights)for(const s of samples){const sample=compose({title:"Cover sample",revision:source.revision,count:1,status:"ready",rights:true,slots:[{...s,number:1}]},{...classic,size:"8.5x11",purpose:"digital",front:false,numbering:false,answers:"none",margin:20,body:10,cellText:10,titleSize:16});
 if(!sample.errors.length&&sample.pages[0]?.blocks[0]){const slug=String(objectValue(s.data).engine??type),block=sample.pages[0].blocks[0];if(slug==="word-search"){const paths=objectValue(s.answer).words;if(Array.isArray(paths))block.paths=paths.slice(0,2) as typeof block.paths;}visuals.push({type:slug,block,layout:sample.layout});}}
 return {facts,visuals,availableSamples:valid.map(s=>({number:s.number,type:String(objectValue(s.data).engine??type)}))};
}
