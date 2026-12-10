// Read-only source files; test recovery using a separate temporary storage root.
import assert from "node:assert/strict";
import {mkdtemp,mkdir,copyFile,readFile,writeFile} from "node:fs/promises";
import path from "node:path";import {tmpdir} from "node:os";
import {PrismaClient} from "@prisma/client";
import {sha} from "../src/modules/export/marketing-render.ts";
import {downloadStudio} from "../src/modules/export/studio-export.ts";
import {downloadCover} from "../src/modules/export/cover.service.ts";
import {downloadBundle} from "../src/modules/production/bundle.service.ts";
import {prisma as shared} from "../src/lib/prisma.ts";
import {generationQueue,exportQueue} from "../src/lib/queue.ts";
import {producerConnection,redisConnection} from "../src/lib/redis.ts";
assert.equal(process.env.PUZZLE_TEST_ISOLATED,"1");
const db=new URL(process.env.DATABASE_URL);assert.equal(db.hostname,"127.0.0.1");assert.equal(db.pathname,"/puzzle_stabilization");
const source=path.resolve(process.env.STORAGE_PATH||"");assert.equal(source,path.resolve("storage-ci"));
const scratch=await mkdtemp(path.join(tmpdir(),"puzzle-release-artifacts-")),restored=path.join(scratch,"restored"),backup=path.join(scratch,"backup"),dbClient=new PrismaClient();
try{
 const bundles=await dbClient.productionBundle.findMany({where:{status:"completed"},orderBy:{createdAt:"desc"}}),bundle=bundles.find(b=>b.manifest?.files?.length===20);assert.ok(bundle,"20-file release bundle missing");
 const selected=bundle.manifest.files,interior=await dbClient.export.findUniqueOrThrow({where:{id:selected.filter(f=>f.kind==="interior")[1].exportId}}),cover=await dbClient.export.findUniqueOrThrow({where:{id:selected.find(f=>f.kind==="cover").exportId}});
 const marketing=await dbClient.export.findFirst({where:{format:"cover-asset",status:"completed",options:{path:["kind"],equals:"marketing"}}});assert.ok(marketing);
 const studioFile=interior.options.files.find(f=>f.kind==="interior");
 const entries=[
 {kind:"interior",relative:path.join("studio-exports",interior.id,studioFile.name),digest:studioFile.sha256,download:()=>downloadStudio(interior.userId,interior.id,"interior")},
 {kind:"cover",relative:path.join("cover-exports",cover.id,cover.options.name),digest:cover.options.sha256,download:()=>downloadCover(cover.userId,cover.bookId,cover.id)},
 {kind:"marketing",relative:path.join("cover-exports",marketing.id,marketing.options.name),digest:marketing.options.sha256,download:()=>downloadCover(marketing.userId,marketing.bookId,marketing.id)},
 {kind:"bundle",relative:path.join("production-bundles",bundle.id,bundle.manifest.archiveName),digest:bundle.manifest.sha256,download:()=>downloadBundle(bundle.userId,bundle.id)}
 ];
 for(const e of entries){const original=path.resolve(source,e.relative);assert.ok(original.startsWith(source+path.sep));const target=path.join(backup,e.relative);await mkdir(path.dirname(target),{recursive:true});await copyFile(original,target);assert.equal(sha(await readFile(target)),e.digest);}
 process.env.STORAGE_PATH=restored;
 for(const e of entries){await assert.rejects(e.download,undefined,"Missing "+e.kind+" must reject");const file=path.join(restored,e.relative);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,Buffer.from("invalid isolated test file"));await assert.rejects(e.download,undefined,"Invalid "+e.kind+" must reject");await copyFile(path.join(backup,e.relative),file);const downloaded=await e.download();assert.equal(sha(downloaded.buffer),e.digest);}
 process.env.STORAGE_PATH=source;
 for(const e of entries)assert.equal(sha((await e.download()).buffer),e.digest);
 console.log("PASS A17 artifact recovery: separate backup, missing/corrupt detection, restored interior, cover, marketing ZIP and 20-file bundle match SHA-256");
}finally{
 process.env.STORAGE_PATH=source;
 try{await Promise.all([generationQueue.close(),exportQueue.close()]);}
 finally{producerConnection.disconnect();redisConnection.disconnect();await Promise.all([dbClient.$disconnect(),shared.$disconnect()]);}
}
console.log("PASS A17 artifact recovery process: queue and database handles closed");
