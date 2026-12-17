import { redis } from "@/lib/redis";

// Redis is a cache here, never the source of truth. If it's down or slow, these
// return null/false within a short timeout instead of hanging the request.

const TIMEOUT_MS = 300;

/** Run a Redis command; null if it fails or takes longer than 300 ms. Never throws. */
export async function bestEffort<T>(p: Promise<T>): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), TIMEOUT_MS);
  });
  try {
    return await Promise.race([p, timeout]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export const cacheGet = (key: string) => bestEffort(redis().get(key));

export async function cacheSet(key: string, value: string, ttlSeconds: number) {
  if (ttlSeconds <= 0) return;
  await bestEffort(redis().set(key, value, "EX", ttlSeconds));
}

export async function cacheDel(key: string) {
  await bestEffort(redis().del(key));
}

/** Add 1 to a counter that expires after `ttlSeconds`. Returns the new count, or null if Redis didn't answer. */
export async function incrementWindow(key: string, ttlSeconds: number) {
  const res = await bestEffort(redis().multi().incr(key).expire(key, ttlSeconds).exec());
  const n = Number(res?.[0]?.[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Push to a capped list (newest first) and publish to a channel, in one round trip. False if Redis didn't answer. */
export async function publishAndKeep(channel: string, listKey: string, payload: string, keep: number) {
  const res = await bestEffort(redis().multi().publish(channel, payload).lpush(listKey, payload).ltrim(listKey, 0, keep - 1).exec());
  return res !== null;
}

/** The first `count` items of a list, or [] if Redis didn't answer. */
export async function listHead(key: string, count: number) {
  return (await bestEffort(redis().lrange(key, 0, count - 1))) ?? [];
}

export type LockResult = { status: "acquired"; release: () => Promise<void> } | { status: "held" } | { status: "unavailable" };

/** Try to take a lock (SET NX PX). "held" means someone else has it; "unavailable" means Redis didn't answer. */
export async function tryLock(key: string, ttlMs: number): Promise<LockResult> {
  const token = Math.random().toString(36).slice(2);
  let answered = false;
  const ok = await bestEffort(
    redis()
      .set(key, token, "PX", ttlMs, "NX")
      .then((r) => {
        answered = true;
        return r;
      }),
  );
  if (ok !== "OK") return answered ? { status: "held" } : { status: "unavailable" };
  const release = async () => {
    // Delete only if we still own it, so we never release someone else's lock.
    await bestEffort(redis().eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", 1, key, token));
  };
  return { status: "acquired", release };
}
