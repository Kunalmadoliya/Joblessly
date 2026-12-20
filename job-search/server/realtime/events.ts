import { z } from "zod";

// Live events sent to the user's open tabs (and kept for the activity feed).
// Types only, no server code: the frontend imports these.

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
  z.object({ type: z.literal("automation.paused"), until: z.string(), reason: z.string() }),
  z.object({ type: z.literal("reply.received"), companyId: z.string(), label: z.string(), summary: z.string() }),
  z.object({ type: z.literal("autopilot.job_ready"), postingId: z.string(), companyName: z.string(), role: z.string() }),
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
