import { z } from "zod";
import { redis } from "../redis";

export const appEvent = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("crawl.progress"),
    jobId: z.string(),
    status: z.enum(["queued", "resolving", "crawling", "enriching", "done", "failed"]),
    message: z.string(),
    companyId: z.string().nullable(),
  }),
  z.object({ type: z.literal("contacts.found"), companyId: z.string(), phones: z.number(), emails: z.number() }),
  z.object({ type: z.literal("company.enriched"), companyId: z.string() }),
  z.object({ type: z.literal("email.sent"), emailId: z.string(), companyId: z.string() }),
  z.object({ type: z.literal("email.failed"), emailId: z.string(), message: z.string() }),
  z.object({
    type: z.literal("inbox.synced"),
    newMessages: z.number(),
    companyReplies: z.number(),
    archived: z.number(),
  }),
  z.object({ type: z.literal("pipeline.changed"), entryId: z.string(), status: z.string(), reason: z.string() }),
  z.object({ type: z.literal("followup.due"), entryId: z.string(), companyName: z.string() }),
  z.object({
    type: z.literal("callback.due"),
    callbackId: z.string(),
    entryId: z.string(),
    companyId: z.string(),
    companyName: z.string(),
    phone: z.string().nullable(),
    note: z.string(),
    attempt: z.number(),
  }),
]);

export type AppEvent = z.infer<typeof appEvent>;
export type TimedEvent = AppEvent & { at: string };

export const userChannel = (userId: string) => `events:user:${userId}`;
const feedKey = (userId: string) => `feed:user:${userId}`;

export async function publish(userId: string, event: AppEvent) {
  const payload = JSON.stringify({ ...event, at: new Date().toISOString() } satisfies TimedEvent);
  const r = redis();
  await r.multi().publish(userChannel(userId), payload).lpush(feedKey(userId), payload).ltrim(feedKey(userId), 0, 49).exec();
}

export async function recentEvents(userId: string): Promise<TimedEvent[]> {
  const raw = await redis().lrange(feedKey(userId), 0, 49);
  return raw.flatMap((s) => {
    try {
      return [JSON.parse(s) as TimedEvent];
    } catch {
      return [];
    }
  });
}
