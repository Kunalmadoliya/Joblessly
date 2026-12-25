import "server-only";
import { keys } from "@/server/cache/keys";
import { incrementWindow } from "@/server/cache/redis-safe";

export const INBOX_AI_PER_DAY = 200;

const istDay = (now: Date) => new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

export async function takeInboxAiBudget(userId: string, now = new Date()) {
  const used = await incrementWindow(keys.inboxAiDay(userId, istDay(now)), 2 * 86_400);
  return used === null || used <= INBOX_AI_PER_DAY;
}
