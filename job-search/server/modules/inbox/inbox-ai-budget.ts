import "server-only";
import { keys } from "@/server/cache/keys";
import { incrementWindow } from "@/server/cache/redis-safe";

/**
 * Inbox sorting runs every 10 minutes and isn't paid for with the user's credits,
 * so cap its AI use: past this many messages a day (India time), mail is sorted by
 * rules only and marked for review, as when AI is off.
 */
export const INBOX_AI_PER_DAY = 200;

const istDay = (now: Date) => new Date(now.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);

/** Count one AI-sorted message. False once today's budget is used. Allowed if Redis doesn't answer. */
export async function takeInboxAiBudget(userId: string, now = new Date()) {
  const used = await incrementWindow(keys.inboxAiDay(userId, istDay(now)), 2 * 86_400);
  return used === null || used <= INBOX_AI_PER_DAY;
}
