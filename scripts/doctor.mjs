import { PrismaClient } from "@prisma/client";
import Redis from "ioredis";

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
const prisma = new PrismaClient();
try {
  await prisma.$queryRaw`SELECT 1`;
  console.log("PostgreSQL: PASS");
  const books = await prisma.book.findMany({ select: { status: true, puzzleCount: true, _count: { select: { bookPuzzles: true } } } });
  console.log("Books across database:", books.length);
  console.log("Book count mismatches:", books.filter(b => b.puzzleCount !== b._count.bookPuzzles).length);
  // Verify the same relations used by the books API, without printing records.
  const sample = await prisma.book.findFirst({ include: { bookPuzzles: { select: { id: true } }, qualityReport: true } });
  console.log("Book library query: PASS" + (sample ? "" : " (empty database)"));
} catch (error) {
  failed = true;
  console.log("PostgreSQL/library query: FAIL [" + code(error) + "]");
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
  console.log("Redis TCP: FAIL [" + code(error) + "]");
} finally {
  redis?.disconnect();
}
if (failed) process.exitCode = 1;
