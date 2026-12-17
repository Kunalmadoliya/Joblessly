import { eq } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { refundSend } from "@/lib/billing/quota";
import { db } from "@/lib/db";
import { emails, user } from "@/lib/db/schema";
import { GmailNotConnected, sendGmail } from "@/lib/mail/gmail";
import { ensureEntry, logActivity, moveEntry } from "@/lib/pipeline";
import { publish } from "@/lib/queue/events";
import type { EmailSendApproved } from "@/server/inngest/events";

/** Send an approved email from the user's Gmail. Does nothing if it was already sent. */
export async function sendApprovedEmail({ emailId, userId }: EmailSendApproved) {
  const email = await db.query.emails.findFirst({ where: eq(emails.id, emailId) });
  if (!email || email.userId !== userId || email.status === "sent") return { skipped: true };
  const sender = await db.query.user.findFirst({ where: eq(user.id, userId) });

  let res: Awaited<ReturnType<typeof sendGmail>>;
  try {
    res = await sendGmail(userId, { to: email.toAddress, subject: email.subject, body: email.body, fromName: sender?.name ?? "" });
  } catch (err) {
    // Retrying won't help until the user reconnects Gmail.
    if (err instanceof GmailNotConnected) throw new NonRetriableError(err.message, { cause: err });
    throw err;
  }

  await db
    .update(emails)
    .set({ status: "sent", gmailMessageId: res.id, gmailThreadId: res.threadId, sentAt: new Date(), error: null })
    .where(eq(emails.id, emailId));
  const entryId = await ensureEntry(userId, email.companyId);
  await logActivity(userId, entryId, "email_sent", `Emailed ${email.toAddress}: "${email.subject}"`, { emailId });
  await moveEntry(userId, entryId, "awaiting", "email sent");
  await publish(userId, { type: "email.sent", emailId, companyId: email.companyId });
  return { skipped: false };
}

/** Called once, after the last retry fails: mark the draft failed and give the send back. */
export async function failEmailSend({ emailId, userId, periodKey }: EmailSendApproved, message: string) {
  await db.update(emails).set({ status: "failed", error: message }).where(eq(emails.id, emailId));
  await refundSend(userId, periodKey);
  await publish(userId, { type: "email.failed", emailId, message });
}
