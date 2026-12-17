// Gets a Gmail access token for a user. Pure logic with its dependencies passed in,
// so it's unit tested without Redis, Postgres or Google.
//
// 1. Cached token (encrypted) → use it.
// 2. Otherwise take a short lock so only one process refreshes, then ask Better Auth
//    (which refreshes with Google if needed). Others wait briefly for the cache.
// 3. If fetching fails twice, mark the user as needing to reconnect and fail without
//    retries. Any later successful fetch clears that mark.

export type FetchedToken = { accessToken: string; expiresAt: Date | null };

export type TokenProviderDeps = {
  cacheGet: (key: string) => Promise<string | null>;
  cacheSet: (key: string, value: string, ttlSeconds: number) => Promise<void>;
  cacheDel: (key: string) => Promise<void>;
  tryLock: (key: string, ttlMs: number) => Promise<{ status: "acquired"; release: () => Promise<void> } | { status: "held" } | { status: "unavailable" }>;
  encrypt: (s: string) => string;
  decrypt: (s: string) => string;
  fetchToken: (userId: string) => Promise<FetchedToken>;
  setNeedsReconnect: (userId: string, value: boolean) => Promise<void>;
  keys: { token: (userId: string) => string; lock: (userId: string) => string };
  sleep: (ms: number) => Promise<void>;
  now: () => number;
};

export class TokenUnavailable extends Error {}

const MAX_CACHE_SECONDS = 55 * 60;
const EXPIRY_MARGIN_MS = 60_000;
const LOCK_TTL_MS = 30_000;
const WAIT_FOR_OTHER_MS = 5_000;
const POLL_MS = 250;
const RETRY_DELAY_MS = 1_500;

export function createTokenProvider(d: TokenProviderDeps) {
  async function readCache(userId: string): Promise<string | null> {
    const stored = await d.cacheGet(d.keys.token(userId));
    if (!stored) return null;
    try {
      return d.decrypt(stored);
    } catch {
      await d.cacheDel(d.keys.token(userId)); // tampered or old key: drop it
      return null;
    }
  }

  async function fetchWithRetry(userId: string): Promise<FetchedToken> {
    try {
      return await d.fetchToken(userId);
    } catch {
      await d.sleep(RETRY_DELAY_MS);
      try {
        return await d.fetchToken(userId);
      } catch (err) {
        throw new TokenUnavailable("Google didn't return a Gmail token.", { cause: err });
      }
    }
  }

  async function fetchAndCache(userId: string): Promise<string> {
    let fetched: FetchedToken;
    try {
      fetched = await fetchWithRetry(userId);
    } catch (err) {
      await d.setNeedsReconnect(userId, true);
      throw err;
    }
    await d.setNeedsReconnect(userId, false);
    const lifetimeMs = fetched.expiresAt ? fetched.expiresAt.getTime() - d.now() - EXPIRY_MARGIN_MS : MAX_CACHE_SECONDS * 1000;
    const ttl = Math.min(MAX_CACHE_SECONDS, Math.floor(lifetimeMs / 1000));
    if (ttl > 0) await d.cacheSet(d.keys.token(userId), d.encrypt(fetched.accessToken), ttl);
    return fetched.accessToken;
  }

  return {
    async getAccessToken(userId: string): Promise<string> {
      const cached = await readCache(userId);
      if (cached) return cached;

      const lock = await d.tryLock(d.keys.lock(userId), LOCK_TTL_MS);
      if (lock.status === "acquired") {
        try {
          return await fetchAndCache(userId);
        } finally {
          await lock.release();
        }
      }
      // Redis is down: no cache to wait on, so fetch directly.
      if (lock.status === "unavailable") return fetchAndCache(userId);
      // Someone else is refreshing: wait for their result rather than refreshing twice.
      for (let waited = 0; waited < WAIT_FOR_OTHER_MS; waited += POLL_MS) {
        await d.sleep(POLL_MS);
        const token = await readCache(userId);
        if (token) return token;
      }
      // They took too long: fetch ourselves.
      return fetchAndCache(userId);
    },

    /** Drop the cached token, e.g. after Gmail answered 401 or the user disconnected. */
    async forget(userId: string) {
      await d.cacheDel(d.keys.token(userId));
    },
  };
}
