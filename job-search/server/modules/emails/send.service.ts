import { NonRetriableError } from "inngest";
import { isBlocked } from "@/server/modules/account/account.repository";
import { commit, refund } from "@/server/modules/billing/billing.service";
import { GmailNotConnected, sendGmail } from "@/server/modules/gmail/gmail.service";
import { downloadFile } from "@/server/integrations/imagekit";
import { findLatestParsedResume } from "@/server/modules/resume/resume.repository";
import { ensureEntry, logActivity, moveEntry } from "@/server/modules/pipeline/pipeline.service";
import { publish } from "@/server/realtime/publish";
import type { EmailSendApproved } from "@/server/inngest/events";
import { findEmail, findUserName, markEmailFailed, markEmailSent } from "./emails.repository";

/** Send an approved email from the user's Gmail. Does nothing if it was already sent. */
export async function sendApprovedEmail({ emailId, userId, periodKey, attachResume }: EmailSendApproved) {
  const email = await findEmail(userId, emailId);
  if (!email || email.status === "sent") return { skipped: true };
  // An email approved before the account was blocked must not go out after it.
  if (await isBlocked(userId)) throw new NonRetriableError("This account is blocked, so the email wasn't sent.");
  const fromName = await findUserName(userId);
  const attachment = attachResume ? await resumeAttachment(userId) : undefined;

  let res: Awaited<ReturnType<typeof sendGmail>>;
  try {
    res = await sendGmail(userId, { to: email.toAddress, subject: email.subject, body: email.body, fromName, attachment });
  } catch (err) {
    // Retrying won't help until the user reconnects Gmail.
    if (err instanceof GmailNotConnected) throw new NonRetriableError(err.message, { cause: err });
    throw err;
  }

  await markEmailSent(userId, emailId, { messageId: res.id, threadId: res.threadId });
  await commit(userId, periodKey);
  const entryId = await ensureEntry(userId, email.companyId);
  await logActivity(userId, entryId, "email_sent", `Emailed ${email.toAddress}: "${email.subject}"`, { emailId });
  await moveEntry(userId, entryId, "awaiting", "email sent");
  await publish(userId, { type: "email.sent", emailId, companyId: email.companyId });
  return { skipped: false };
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
