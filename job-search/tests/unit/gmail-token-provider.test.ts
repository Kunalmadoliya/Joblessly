import { describe, expect, it, vi } from "vitest";
import { createTokenProvider, TokenUnavailable, type FetchedToken, type TokenProviderDeps } from "@/server/modules/gmail/token-provider";

const NOW = Date.parse("2026-12-17T10:00:00Z");
const tick = () => new Promise<void>((r) => setTimeout(r, 1));

function setup(opts: { fetch?: () => Promise<FetchedToken>; redisDown?: boolean } = {}) {
  const store = new Map<string, { value: string; ttl: number }>();
  const locks = new Set<string>();
  const reconnect: boolean[] = [];
  const fetchToken = vi.fn(
    opts.fetch ??
      (async () => {
        await new Promise((r) => setTimeout(r, 20));
        return { accessToken: "ya29.fresh", expiresAt: new Date(NOW + 3600_000) };
      }),
  );
  const sleep = vi.fn(tick);
  const deps: TokenProviderDeps = {
    cacheGet: async (k) => (opts.redisDown ? null : (store.get(k)?.value ?? null)),
    cacheSet: async (k, value, ttl) => {
      if (!opts.redisDown) store.set(k, { value, ttl });
    },
    cacheDel: async (k) => {
      store.delete(k);
    },
    tryLock: async (k) => {
      if (opts.redisDown) return { status: "unavailable" };
      if (locks.has(k)) return { status: "held" };
      locks.add(k);
      return { status: "acquired", release: async () => void locks.delete(k) };
    },
    encrypt: (s) => `enc(${s})`,
    decrypt: (s) => {
      const m = s.match(/^enc\((.*)\)$/);
      if (!m) throw new Error("bad");
      return m[1];
    },
    fetchToken,
    setNeedsReconnect: async (_u, v) => void reconnect.push(v),
    keys: { token: (u) => `at:${u}`, lock: (u) => `lock:${u}` },
    sleep,
    now: () => NOW,
  };
  return { provider: createTokenProvider(deps), store, fetchToken, reconnect, sleep };
}

describe("Gmail token provider", () => {
  it("uses the cached token without asking Better Auth", async () => {
    const t = setup();
    t.store.set("at:u1", { value: "enc(ya29.cached)", ttl: 100 });
    expect(await t.provider.getAccessToken("u1")).toBe("ya29.cached");
    expect(t.fetchToken).not.toHaveBeenCalled();
  });

  it("fetches on a miss and caches the token encrypted, expiring a minute early", async () => {
    const t = setup();
    expect(await t.provider.getAccessToken("u1")).toBe("ya29.fresh");
    expect(t.store.get("at:u1")).toEqual({ value: "enc(ya29.fresh)", ttl: 55 * 60 });
    expect(t.reconnect).toEqual([false]);
  });

  it("caches for less time when the token expires sooner", async () => {
    const t = setup({ fetch: async () => ({ accessToken: "ya29.short", expiresAt: new Date(NOW + 10 * 60_000) }) });
    await t.provider.getAccessToken("u1");
    expect(t.store.get("at:u1")?.ttl).toBe(9 * 60);
  });

  it("doesn't cache a token that's about to expire", async () => {
    const t = setup({ fetch: async () => ({ accessToken: "ya29.dying", expiresAt: new Date(NOW + 30_000) }) });
    expect(await t.provider.getAccessToken("u1")).toBe("ya29.dying");
    expect(t.store.has("at:u1")).toBe(false);
  });

  it("refreshes once when many requests arrive together", async () => {
    const t = setup();
    const results = await Promise.all(Array.from({ length: 10 }, () => t.provider.getAccessToken("u1")));
    expect(new Set(results)).toEqual(new Set(["ya29.fresh"]));
    expect(t.fetchToken).toHaveBeenCalledTimes(1);
  });

  it("rides out one failed fetch without marking the user", async () => {
    let calls = 0;
    const t = setup({
      fetch: async () => {
        if (++calls === 1) throw new Error("network blip");
        return { accessToken: "ya29.ok", expiresAt: null };
      },
    });
    expect(await t.provider.getAccessToken("u1")).toBe("ya29.ok");
    expect(t.reconnect).toEqual([false]);
  });

  it("marks the user as needing to reconnect after two failures", async () => {
    const t = setup({ fetch: async () => Promise.reject(new Error("FAILED_TO_GET_ACCESS_TOKEN")) });
    await expect(t.provider.getAccessToken("u1")).rejects.toBeInstanceOf(TokenUnavailable);
    expect(t.fetchToken).toHaveBeenCalledTimes(2);
    expect(t.reconnect).toEqual([true]);
  });

  it("goes straight to Better Auth when Redis is down, without waiting", async () => {
    const t = setup({ redisDown: true });
    expect(await t.provider.getAccessToken("u1")).toBe("ya29.fresh");
    expect(t.sleep).not.toHaveBeenCalled();
  });

  it("drops a cached value it can't decrypt and fetches a new token", async () => {
    const t = setup();
    t.store.set("at:u1", { value: "garbage", ttl: 100 });
    expect(await t.provider.getAccessToken("u1")).toBe("ya29.fresh");
    expect(t.store.get("at:u1")?.value).toBe("enc(ya29.fresh)");
  });

  it("forget() removes the cached token", async () => {
    const t = setup();
    await t.provider.getAccessToken("u1");
    await t.provider.forget("u1");
    expect(t.store.has("at:u1")).toBe(false);
  });
});
