import { eventType } from "inngest";
import { z } from "zod";

// Every background event in the app, with its payload schema.
// Send with: inngest.send(crawlRequested.create({ ... }, { id }))
// Passing `id` makes the send idempotent: Inngest drops a second event with the same id.

export const crawlRequestedData = z.object({
  jobId: z.string(),
  userId: z.string(),
  query: z.string(),
  domain: z.string().optional(),
  credit: z.string().optional(),
});
export type CrawlRequested = z.infer<typeof crawlRequestedData>;
export const crawlRequested = eventType("crawl/company.requested", { schema: crawlRequestedData });

export const emailSendApprovedData = z.object({
  emailId: z.string(),
  userId: z.string(),
  // The credit key for the send (a reservation id; named periodKey for events already in flight).
  periodKey: z.string(),
  // Attach the user's latest resume file. Absent on events sent before this existed.
  attachResume: z.boolean().optional(),
});
export type EmailSendApproved = z.infer<typeof emailSendApprovedData>;
export const emailSendApproved = eventType("email/send.approved", { schema: emailSendApprovedData });

export const inboxSyncRequested = eventType("inbox/sync.requested", {
  schema: z.object({ userId: z.string() }),
});

export const callbackScheduled = eventType("callback/scheduled", {
  schema: z.object({
    callbackId: z.string(),
    userId: z.string(),
    dueAt: z.string(),
  }),
});

export const resumeUploadedData = z.object({ resumeId: z.string(), userId: z.string() });
export const resumeUploaded = eventType("resume/uploaded", { schema: resumeUploadedData });

// A background run the user is waiting on (see server/modules/runs).
export const runEventData = z.object({ runId: z.string(), userId: z.string() });
export const draftRequested = eventType("outreach/draft.requested", { schema: runEventData });
export const webSearchRequested = eventType("company/web-search.requested", { schema: runEventData });

export const accountDeleted = eventType("account/deleted", {
  schema: z.object({ userId: z.string() }),
});

/** Add to every function that works for one user: deleting the account stops its runs. */
export const cancelOnAccountDeleted = [{ event: accountDeleted, match: "data.userId" }];

/** A verified Razorpay webhook we act on. The webhook route only checks and forwards it. */
export const paymentEventData = z.object({
  event: z.enum(["payment.captured", "order.paid", "payment.failed"]),
  orderId: z.string(),
  paymentId: z.string(),
});
export type PaymentEvent = z.infer<typeof paymentEventData>;
export const paymentEventReceived = eventType("billing/razorpay.event", { schema: paymentEventData });

export const importRequested = eventType("import/sheet.requested", { schema: runEventData });

// The one automatic follow-up for a company, due 3 days after the first email (see server/modules/replies).
export const followUpScheduled = eventType("followup/scheduled", {
  schema: z.object({ followUpId: z.string(), userId: z.string(), dueAt: z.string() }),
});

// Job Alert Autopilot: an alert from one of the user's portals, then each job in it.
export const jobAlertReceived = eventType("autopilot/alert.received", {
  schema: z.object({ userId: z.string(), gmailMessageId: z.string(), portal: z.enum(["linkedin", "naukri", "indeed", "foundit", "internshala"]) }),
});
export const jobPostingQueuedData = z.object({ userId: z.string(), postingId: z.string() });
export const jobPostingQueued = eventType("autopilot/job.queued", { schema: jobPostingQueuedData });
