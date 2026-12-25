import IORedis, { type Redis } from "ioredis";
import { env } from "./env";

const g = globalThis as unknown as { __redis?: Redis };

export function redis(): Redis {
  if (!g.__redis) {
    g.__redis = new IORedis(env().REDIS_URL, { maxRetriesPerRequest: 1 });
    g.__redis.on("error", () => undefined);
  }
  return g.__redis;
}

export function newRedisConnection(): Redis {
  return new IORedis(env().REDIS_URL, { maxRetriesPerRequest: null });
}
