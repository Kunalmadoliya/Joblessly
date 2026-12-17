import { describe, expect, it } from "vitest";

// Runs only against a throwaway Redis named in TEST_REDIS_URL.
describe.skipIf(!process.env.TEST_REDIS_URL)("cache helpers with real Redis", async () => {
  process.env.REDIS_URL = process.env.TEST_REDIS_URL;
  process.env.DATABASE_URL ??= "postgres://unused:unused@127.0.0.1:1/unused";
  process.env.BETTER_AUTH_SECRET ??= "integration-test-secret-integration-test-secret";
  const { cacheGet, cacheSet, tryLock } = await import("@/server/cache/redis-safe");

  it("stores and reads values", async () => {
    await cacheSet("test:k", "v", 60);
    expect(await cacheGet("test:k")).toBe("v");
  });

  it("lets one holder take a lock, and only the holder release it", async () => {
    const first = await tryLock("test:lock", 5000);
    expect(first.status).toBe("acquired");
    expect((await tryLock("test:lock", 5000)).status).toBe("held");
    if (first.status === "acquired") await first.release();
    expect((await tryLock("test:lock", 5000)).status).toBe("acquired");
  });
});
