import { NonRetriableError } from "inngest";
import { HttpError } from "@/lib/api";
import { isBlocked } from "@/server/modules/account/account.repository";
import { commit, refund } from "@/server/modules/billing/billing.service";
import { GmailNotConnected, sendGmail, sentMessageId } from "@/server/modules/gmail/gmail.service";
import { findSentEmailInThread } from "@/server/modules/replies/replies.repository";
import { followUpSent, scheduleFollowUp } from "@/server/modules/replies/replies.service";
import { findSettings } from "@/server/modules/autopilot/autopilot.repository";
import { afterUserQuietHours } from "@/server/modules/autopilot/job-match";
import { recordSendFailure } from "@/server/modules/directory/directory.repository";
import { GmailApiError } from "@/server/integrations/gmail-api";
import { downloadFile } from "@/server/integrations/imagekit";
import { findLatestParsedResume } from "@/server/modules/resume/resume.repository";
import { ensureEntry, logActivity, moveEntry } from "@/server/modules/pipeline/pipeline.service";
import { publish } from "@/server/realtime/publish";
import type { EmailSendApproved } from "@/server/inngest/events";
import { findEmail, findUserName, markEmailFailed, markEmailSent } from "./emails.repository";
import { guardSend, pauseAutomation, planAutomatedSend, recordSent } from "./send-guard";
import { isGmailThrottle, withOptOutFooter } from "./send-rules";

/**
 * When the email may go out: null for a manual send (now), or a time for an automated one
 * (a paced slot outside quiet hours and past any pause).
 */
export async function planSend({ emailId, userId }: Pick<EmailSendApproved, "emailId" | "userId">): Promise<string | null> {
  const email = await findEmail(userId, emailId);
  if (!email || email.status === "sent" || email.kind === "manual") return null;
  const slot = await planAutomatedSend(userId);
  if (email.kind !== "autopilot") return slot.toISOString();
  // Approved Autopilot emails also wait out the quiet hours the user set.
  const s = await findSettings(userId);
  return (s ? afterUserQuietHours(slot, s.quietStart, s.quietEnd) : slot).toISOString();
}

/** Send an approved email from the user's Gmail. Does nothing if it was already sent. */
export async function sendApprovedEmail({ emailId, userId, periodKey, attachResume }: EmailSendApproved) {
  const email = await findEmail(userId, emailId);
  if (!email || email.status === "sent") return { skipped: true };
  // An email approved before the account was blocked must not go out after it.
  if (await isBlocked(userId)) throw new NonRetriableError("This account is blocked, so the email wasn't sent.");

  // The rules again, right before Gmail: things may have changed since the user clicked send.
  const automated = email.kind !== "manual";
  const body = automated ? withOptOutFooter(email.body) : email.body;
  try {
    await guardSend(userId, { to: email.toAddress, body, companyId: email.companyId, kind: email.kind, emailId, dailyReserved: true });
  } catch (err) {
    if (err instanceof HttpError) throw new NonRetriableError(err.message, { cause: err });
    throw err;
  }

  const fromName = await findUserName(userId);
  const attachment = attachResume ? await resumeAttachment(userId) : undefined;

  // A follow-up replies in the first email's Gmail thread.
  const thread = email.kind === "follow_up" ? await threadReply(userId, email.gmailThreadId) : {};

  let res: Awaited<ReturnType<typeof sendGmail>>;
  try {
    res = await sendGmail(userId, { to: email.toAddress, subject: email.subject, body, fromName, attachment, ...thread });
  } catch (err) {
    // Retrying won't help until the user reconnects Gmail.
    if (err instanceof GmailNotConnected) throw new NonRetriableError(err.message, { cause: err });
    // Gmail says slow down, or the account is restricted: stop automation for a day, don't retry.
    if (err instanceof GmailApiError && isGmailThrottle(err.status, err.message)) {
      await pauseAutomation(userId, "Gmail asked us to slow down. Automated sending is paused for 24 hours.");
      throw new NonRetriableError("Gmail asked us to slow down, so this email wasn't sent. Try again later.", { cause: err });
    }
    // Gmail refused the address itself: count it against the shared contact (two marks it stale).
    // From the send result only, never from mailbox content.
    if (err instanceof GmailApiError && err.status === 400 && /invalid (to|recipient)|address/i.test(err.message)) {
      await recordSendFailure(email.toAddress).catch(() => undefined);
      throw new NonRetriableError("Gmail says this address isn't valid. Try another contact.", { cause: err });
    }
    throw err;
  }

  await markEmailSent(userId, emailId, { messageId: res.id, threadId: res.threadId });
  await recordSent(userId, email);
  await commit(userId, periodKey);
  const entryId = await ensureEntry(userId, email.companyId);
  await logActivity(userId, entryId, "email_sent", `Emailed ${email.toAddress}: "${email.subject}"`, { emailId });
  await moveEntry(userId, entryId, "awaiting", "email sent");
  await publish(userId, { type: "email.sent", emailId, companyId: email.companyId });
  if (email.kind === "follow_up") await followUpSent(userId, emailId);
  else await scheduleFollowUp(userId, email).catch((err) => console.error("Couldn't schedule the follow-up", err));
  return { skipped: false };
}

/** Thread details for a reply: Gmail's thread id and the first message's Message-ID. */
async function threadReply(userId: string, threadId: string | null) {
  if (!threadId) return {};
  const first = await findSentEmailInThread(userId, threadId);
  const inReplyTo = first?.gmailMessageId ? await sentMessageId(userId, first.gmailMessageId) : null;
  return { threadId, ...(inReplyTo ? { inReplyTo } : {}) };
}

/** The user's latest resume as a file to attach. The email says it's attached, so a missing file stops the send. */
async function resumeAttachment(userId: string) {
  const resume = await findLatestParsedResume(userId);
  if (!resume?.filePath) throw new NonRetriableError("Your resume file is gone. Upload it again in Profile, then send.");
  return { fileName: resume.fileName, mime: resume.mime, bytes: await downloadFile(resume.filePath) };
}

/** Called once, after the last retry fails: mark the email failed and give the send back. */
export async function failEmailSend({ emailId, userId, periodKey }: EmailSendApproved, message: string) {
  await markEmailFailed(userId, emailId, message);
  await refund(userId, periodKey);
  await publish(userId, { type: "email.failed", emailId, message });
}
