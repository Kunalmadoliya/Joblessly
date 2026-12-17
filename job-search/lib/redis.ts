import IORedis, { type Redis } from "ioredis";
import { env } from "./env";

// Use through server/cache/redis-safe.ts, which gives every command a short timeout.

const g = globalThis as unknown as { __redis?: Redis };

/**
 * Shared client for commands. While Redis is unreachable, a command fails after one
 * reconnect attempt instead of waiting in memory until Redis comes back.
 */
export function redis(): Redis {
  if (!g.__redis) {
    g.__redis = new IORedis(env().REDIS_URL, { maxRetriesPerRequest: 1 });
    g.__redis.on("error", () => undefined); // failures surface per command
  }
  return g.__redis;
}

/** A separate connection for SUBSCRIBE (a subscribed connection can't run other commands). */
export function newRedisConnection(): Redis {
  return new IORedis(env().REDIS_URL, { maxRetriesPerRequest: null });
}
