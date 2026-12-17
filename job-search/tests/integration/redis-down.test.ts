import { describe, expect, it } from "vitest";

// No database needed: points the app at a Redis port where nothing listens.
describe("when Redis is down", async () => {
  process.env.REDIS_URL = "redis://127.0.0.1:1";
  process.env.DATABASE_URL ??= "postgres://unused:unused@127.0.0.1:1/unused";
  process.env.BETTER_AUTH_SECRET ??= "integration-test-secret-integration-test-secret";
  const { cacheGet, cacheSet, tryLock } = await import("@/server/cache/redis-safe");
  const { publish, recentEvents } = await import("@/server/realtime/publish");
  const { rateLimit } = await import("@/server/cache/rate-limit");

  it("cache helpers answer within the timeout instead of hanging", async () => {
    const started = Date.now();
    expect(await cacheGet("gmail:at:x")).toBeNull();
    await cacheSet("gmail:at:x", "v", 60);
    expect(await tryLock("lock:x", 1000)).toEqual({ status: "unavailable" });
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("live updates and the feed give up quickly instead of blocking the work that sent them", async () => {
    const started = Date.now();
    await publish("u1", { type: "pipeline.changed", entryId: "e1", status: "called", reason: "test" });
    expect(await recentEvents("u1")).toEqual([]);
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it("rate limits let the request through instead of hanging", async () => {
    const started = Date.now();
    for (let i = 0; i < 5; i++) await rateLimit("test:u1", 1, 60, "tests a minute");
    expect(Date.now() - started).toBeLessThan(3_000);
  });
});
