// Every Redis key the app uses is built here, so names never drift.

export const keys = {
  /** Cached Gmail access token (encrypted). */
  gmailAccessToken: (userId: string) => `gmail:at:${userId}`,
  /** Held while one process refreshes a user's Gmail token. */
  gmailRefreshLock: (userId: string) => `lock:gmail-refresh:${userId}`,
};
