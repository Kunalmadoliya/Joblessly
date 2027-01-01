export const keys = {
  gmailAccessToken: (userId: string) => `gmail:at:${userId}`,
  gmailRefreshLock: (userId: string) => `lock:gmail-refresh:${userId}`,
  userChannel: (userId: string) => `events:user:${userId}`,
  userFeed: (userId: string) => `feed:user:${userId}`,
  inboxAiDay: (userId: string, day: string) => `inbox-ai:${userId}:${day}`,
  rateLimit: (name: string, window: number) => `rl:${name}:${window}`,
  alertJobs: (userId: string, messageId: string) => `alert-jobs:${userId}:${messageId}`,
  inboxSyncLock: (userId: string) => `lock:inbox-sync:${userId}`,
};
