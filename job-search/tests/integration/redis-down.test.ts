import { describe, expect, it } from "vitest";

// No database needed: points the app at a Redis port where nothing listens.
describe("cache helpers when Redis is down", async () => {
  process.env.REDIS_URL = "redis://127.0.0.1:1";
  process.env.DATABASE_URL ??= "postgres://unused:unused@127.0.0.1:1/unused";
  process.env.BETTER_AUTH_SECRET ??= "integration-test-secret-integration-test-secret";
  const { cacheGet, cacheSet, tryLock } = await import("@/server/cache/redis-safe");

  it("answer within the timeout instead of hanging", async () => {
    const started = Date.now();
    expect(await cacheGet("gmail:at:x")).toBeNull();
    await cacheSet("gmail:at:x", "v", 60);
    expect(await tryLock("lock:x", 1000)).toEqual({ status: "unavailable" });
    expect(Date.now() - started).toBeLessThan(2_000);
  });
});
