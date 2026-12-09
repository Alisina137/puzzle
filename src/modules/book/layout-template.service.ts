import {prisma} from "@/lib/prisma";
import {Prisma} from "@prisma/client";
import {randomUUID} from "node:crypto";
import {presets,templateSchema,type LayoutPlan} from "@/lib/composer-contract";
type Input={name:string;description:string;layout:LayoutPlan};
type Meta={studio:1;owner:string;root:string;revision:number;archived:boolean;layout:LayoutPlan;previous?:string};
export class TemplateError extends Error{constructor(message:string,public status=409){super(message)}}
function meta(config:unknown):Meta|null{const c=config as Meta|null;return c?.studio===1&&typeof c.owner==="string"&&typeof c.root==="string"&&Number.isInteger(c.revision)?c:null;}
export async function templateList(owner:string,archived=false){
 const rows=await prisma.template.findMany({where:{config:{path:["owner"],equals:owner}},orderBy:[{createdAt:"desc"},{id:"desc"}]});
 const latest=new Map<string,typeof rows[number]>();
 for(const row of rows){const m=meta(row.config);if(m&&m.owner===owner&&(!latest.has(m.root)||meta(latest.get(m.root)!.config)!.revision<m.revision))latest.set(m.root,row);}
 return [...latest.values()].filter(row=>meta(row.config)!.archived===archived).map(row=>({id:row.id,name:row.name,description:row.description,config:meta(row.config),createdAt:row.createdAt}));
}
export async function getTemplate(owner:string,id:string){
 if(Object.prototype.hasOwnProperty.call(presets,id))return {id,name:id==="large"?"Large Print":id[0].toUpperCase()+id.slice(1),description:"Built-in template",layout:presets[id as keyof typeof presets],revision:1,system:true,archived:false};
 const row=await prisma.template.findFirst({where:{id,config:{path:["owner"],equals:owner}}});const m=meta(row?.config);
 if(!row||!m||m.owner!==owner)throw new TemplateError("Template unavailable",404);
 return {id:row.id,name:row.name,description:row.description||"",layout:m.layout,revision:m.revision,system:false,archived:m.archived};
}
export async function saveTemplate(owner:string,input:Input,previous?:string,archive=false){
 const value=templateSchema.parse(input);
 return prisma.$transaction(async tx=>{
 await tx.$queryRaw`SELECT id FROM users WHERE id=${owner} FOR UPDATE`;
 let root:string=randomUUID(),revision=1;
 if(previous){const row=await tx.template.findFirst({where:{id:previous,config:{path:["owner"],equals:owner}}});const m=meta(row?.config);if(!row||!m||m.owner!==owner)throw new TemplateError("Template unavailable",404);const rows=await tx.template.findMany({where:{config:{path:["owner"],equals:owner}},select:{config:true}});if(rows.some(r=>{const c=meta(r.config);return c?.root===m.root&&c.revision>m.revision}))throw new TemplateError("Template revision changed; open the latest revision");root=m.root;revision=m.revision+1;}
 const config:Meta={studio:1,owner,root,revision,archived:archive,layout:value.layout,...(previous?{previous}:{})};
 const row=await tx.template.create({data:{name:value.name,description:value.description,config:config as unknown as Prisma.InputJsonValue}});return {id:row.id};
 },{timeout:30000});
}
