import {databaseUrl} from "../src/lib/database-url.ts";
import {safeErrorCode} from "../src/lib/read-retry.ts";
import {lookup} from "node:dns/promises";
import net from "node:net";
import { PrismaClient } from "@prisma/client";
import Redis from "ioredis";
import {execFileSync} from "node:child_process";

let failed = false;
function code(error) {
  const v = error?.code ?? error?.errorCode;
  return typeof v === "string" && /^[A-Z0-9_]{1,32}$/.test(v) ? v : "UNKNOWN";
}
console.log("PuzzleForge local connectivity checks (read only)");
for (const key of ["DATABASE_URL", "REDIS_URL", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN", "NEXTAUTH_SECRET", "NEXTAUTH_URL"]) {
  console.log(key + ": " + (process.env[key]?.trim() ? "configured" : "MISSING"));
  if (!process.env[key]?.trim()) failed = true;
}
try {
  const url=new URL(process.env.DATABASE_URL||"");
  console.log("Database connection mode:",url.hostname.includes("-pooler.")?"pooled":"direct");
  console.log("Database TLS mode:",url.searchParams.get("sslmode")||"not specified");
  await lookup(url.hostname);console.log("Database DNS: PASS");
  await new Promise((resolve,reject)=>{const socket=net.createConnection({host:url.hostname,port:Number(url.port||5432)});socket.setTimeout(5000);socket.once("connect",()=>{socket.destroy();resolve();});socket.once("error",reject);socket.once("timeout",()=>{socket.destroy();reject(new Error("TCP timeout"));});});
  console.log("Database TCP: PASS");
}catch(error){console.log("Database DNS/TCP: FAIL ["+safeErrorCode(error)+"]");failed=true;}
const prisma = new PrismaClient({datasourceUrl:databaseUrl(process.env.DATABASE_URL)});
try {
  await prisma.$queryRaw`SELECT 1`;
  console.log("PostgreSQL: PASS");
  const books = await prisma.book.findMany({ select: { status: true, generationSettings:true, puzzleCount: true, _count: { select: { bookPuzzles: true } } } });
  console.log("Books across database:", books.length);
  console.log("Book count mismatches:", books.filter(b => {const status=b.status==="archived"?(b.generationSettings?._studio?.previousStatus??"archived"):b.status;return b.puzzleCount !== b._count.bookPuzzles&&!(b._count.bookPuzzles<b.puzzleCount&&["draft","pending","generating","failed","canceled","cancel-requested"].includes(status));}).length);
  // Verify the same relations used by the books API, without printing records.
  const sample = await prisma.book.findFirst({ include: { bookPuzzles: { select: { id: true } }, qualityReport: true } });
  console.log("Book library query: PASS" + (sample ? "" : " (empty database)"));
  await Promise.all([prisma.productionRecipe.count(),prisma.productionBatch.count(),prisma.productionChild.count(),prisma.productionBundle.count()]);
  console.log("Production schema query: PASS");
} catch (error) {
  failed = true;
  console.log("PostgreSQL/library query: FAIL [" + safeErrorCode(error) + "]");
} finally {
  await prisma.$disconnect();
}
let redis;
try {
  const url = new URL(process.env.REDIS_URL ?? "");
  if (!["redis:", "rediss:"].includes(url.protocol)) throw new Error("Invalid protocol");
  redis = new Redis(url.toString(), { lazyConnect: true, connectTimeout: 10000, commandTimeout: 10000, retryStrategy: () => null });
  redis.on("error", () => {});
  await redis.connect();
  if (await redis.ping() !== "PONG") throw new Error("Unexpected response");
  console.log("Redis TCP: PASS");
} catch (error) {
  failed = true;
  console.log("Redis TCP: FAIL [" + safeErrorCode(error) + "]");
} finally {
  redis?.disconnect();
}
try{execFileSync(process.env.PUZZLE_PDFTOPPM?.trim().replace(/^"|"$/g,"")||"pdftoppm",["-v"],{timeout:3000,stdio:"ignore",windowsHide:true});console.log("Cover image renderer (Poppler): PASS");}catch{console.log("Cover image renderer (Poppler): NOT FOUND OR UNAVAILABLE — PDF preview/export still available; PNG/JPEG and marketing ZIP require pdftoppm. Set PUZZLE_PDFTOPPM if needed.");}
if (failed) process.exitCode = 1;
