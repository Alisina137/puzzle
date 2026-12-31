import {Prisma} from "@prisma/client";
import {prisma} from "@/lib/prisma";
import {LIST_SIZE,pageResult} from "@/lib/list-pagination";
type Row={id:string;bookId:string;format:string;status:string;url:string|null;filesize:number|null;createdAt:Date;completedAt:Date|null;title:string;revision:string|null;pageCount:number|null};
export async function exportPage(owner:string,opts:{bookId?:string;search:string;format:string;status:string;page:number}){
 const conditions:Prisma.Sql[]=[Prisma.sql`e."userId"=${owner} AND b."userId"=${owner}`];
 if(opts.bookId)conditions.push(Prisma.sql`e."bookId"=${opts.bookId}`);
 if(opts.search)conditions.push(Prisma.sql`strpos(lower(COALESCE(e.options->'plan'->>'title',b.title)),lower(${opts.search}))>0`);
 if(["studio-pdf","pdf","cover-asset"].includes(opts.format))conditions.push(Prisma.sql`e.format=${opts.format}`);
 if(opts.status==="ready")conditions.push(Prisma.sql`e.status='completed'`);
 if(opts.status==="failed")conditions.push(Prisma.sql`e.status IN ('failed','expired','blocked')`);
 const where=Prisma.join(conditions," AND ");
 const [count,rows]=await Promise.all([
  prisma.$queryRaw<{n:bigint}[]>(Prisma.sql`SELECT count(*) n FROM exports e JOIN books b ON b.id=e."bookId" WHERE ${where}`),
  prisma.$queryRaw<Row[]>(Prisma.sql`SELECT e.id,e."bookId",e.format,e.status,e.url,e.filesize,e."createdAt",e."completedAt",
    COALESCE(e.options->'plan'->>'title',b.title) AS title,e.options->'plan'->>'revision' AS revision,
    CASE WHEN jsonb_typeof(e.options->'plan'->'pages')='array' THEN jsonb_array_length(e.options->'plan'->'pages') ELSE NULL END AS "pageCount"
    FROM exports e JOIN books b ON b.id=e."bookId" WHERE ${where}
    ORDER BY e."createdAt" DESC,e.id DESC LIMIT ${LIST_SIZE} OFFSET ${(opts.page-1)*LIST_SIZE}`)
 ]);
 return pageResult(rows,Number(count[0]?.n??0),opts.page);
}
