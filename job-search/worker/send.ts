import type { Job } from "bullmq";
import { eq } from "drizzle-orm";
import { refundSend } from "../lib/billing/quota";
import { db } from "../lib/db";
import { emails, user } from "../lib/db/schema";
import { GmailNotConnected, sendGmail } from "../lib/mail/gmail";
import { ensureEntry, logActivity, moveEntry } from "../lib/pipeline";
import { publish } from "../lib/queue/events";
import type { SendJob } from "../lib/queue";

export async function processSend(job: Job<SendJob>) {
  const { emailId, userId, periodKey } = job.data;
  const email = await db.query.emails.findFirst({ where: eq(emails.id, emailId) });
  if (!email || email.userId !== userId || email.status === "sent") return;
  const sender = await db.query.user.findFirst({ where: eq(user.id, userId) });

  try {
    const res = await sendGmail(userId, { to: email.toAddress, subject: email.subject, body: email.body, fromName: sender?.name ?? "" });
    await db.update(emails).set({ status: "sent", gmailMessageId: res.id, gmailThreadId: res.threadId, sentAt: new Date(), error: null }).where(eq(emails.id, emailId));
    const entryId = await ensureEntry(userId, email.companyId);
    await logActivity(userId, entryId, "email_sent", `Emailed ${email.toAddress}: "${email.subject}"`, { emailId });
    await moveEntry(userId, entryId, "awaiting", "email sent");
    await publish(userId, { type: "email.sent", emailId, companyId: email.companyId });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Sending failed.";
    const final = err instanceof GmailNotConnected || job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    if (!final) throw err;
    await db.update(emails).set({ status: "failed", error: message }).where(eq(emails.id, emailId));
    await refundSend(userId, periodKey);
    await publish(userId, { type: "email.failed", emailId, message });
  }
}
