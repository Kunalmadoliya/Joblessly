// Every Redis key the app uses is built here, so names never drift.

export const keys = {
  /** Cached Gmail access token (encrypted). */
  gmailAccessToken: (userId: string) => `gmail:at:${userId}`,
  /** Held while one process refreshes a user's Gmail token. */
  gmailRefreshLock: (userId: string) => `lock:gmail-refresh:${userId}`,
  /** Pub/sub channel the open tabs of one user listen on (/api/events). */
  userChannel: (userId: string) => `events:user:${userId}`,
  /** The user's last 50 events, for the activity feed. */
  userFeed: (userId: string) => `feed:user:${userId}`,
  /** Messages sorted with AI for one user on one day (India time). */
  inboxAiDay: (userId: string, day: string) => `inbox-ai:${userId}:${day}`,
  /** Fixed-window rate limit counter. */
  rateLimit: (name: string, window: number) => `rl:${name}:${window}`,
};
