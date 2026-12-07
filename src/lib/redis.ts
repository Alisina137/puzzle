import { Redis as UpstashRedis } from "@upstash/redis";
import Redis from "ioredis";
import "dotenv/config";

// For Upstash REST API
export const redis = UpstashRedis.fromEnv();

// For BullMQ connection - using ioredis
// BullMQ needs a standard Redis connection
// We'll use ioredis with the REDIS_URL
const redisUrl = process.env.REDIS_URL || "";

// Create the connection for BullMQ
export const redisConnection = new Redis(redisUrl, {
  lazyConnect: true,
  maxRetriesPerRequest: null,
  enableReadyCheck: false,
  retryStrategy: (times: number) => Math.min(times * 1000, 10000),
});

// Queue producers fail within a bounded time; workers continue reconnecting.
export const producerConnection = new Redis(redisUrl, {
  maxRetriesPerRequest: 1, enableReadyCheck: false, connectTimeout: 10000, commandTimeout: 10000,
  lazyConnect: true, retryStrategy: times => Math.min(times*1000,10000),
});
producerConnection.on("error", e => console.warn("[Redis] Producer:", e.name));
redisConnection.on("error", e => console.warn("[Redis] Worker:", e.name));

// Helper function to test connection
export async function testRedisConnection(): Promise<boolean> {
  try {
    await redis.ping();
    console.log("? Redis connection is healthy");
    return true;
  } catch (error) {
    console.error("? Redis connection failed:", error);
    return false;
  }
}

// Check if Redis is configured
export function isRedisConfigured(): boolean {
  return (
    !!process.env.REDIS_URL ||
    (!!process.env.UPSTASH_REDIS_REST_URL &&
      !!process.env.UPSTASH_REDIS_REST_TOKEN)
  );
}
