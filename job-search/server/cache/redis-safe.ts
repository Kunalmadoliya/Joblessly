import { redis } from "@/lib/redis";

const TIMEOUT_MS = 300;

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

export async function incrementWindow(key: string, ttlSeconds: number) {
  const res = await bestEffort(redis().multi().incr(key).expire(key, ttlSeconds).exec());
  const n = Number(res?.[0]?.[1]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function publishAndKeep(channel: string, listKey: string, payload: string, keep: number) {
  const res = await bestEffort(redis().multi().publish(channel, payload).lpush(listKey, payload).ltrim(listKey, 0, keep - 1).exec());
  return res !== null;
}

export async function listHead(key: string, count: number) {
  return (await bestEffort(redis().lrange(key, 0, count - 1))) ?? [];
}

export type LockResult = { status: "acquired"; release: () => Promise<void> } | { status: "held" } | { status: "unavailable" };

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
    await bestEffort(redis().eval("if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end", 1, key, token));
  };
  return { status: "acquired", release };
}
