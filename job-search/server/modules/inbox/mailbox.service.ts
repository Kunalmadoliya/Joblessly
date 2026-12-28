import "server-only";
import { HttpError } from "@/lib/api";
import { GmailApiError } from "@/server/integrations/gmail-api";
import { createPersonalEmail, deleteUnsentPersonalEmail, markEmailSent } from "@/server/modules/emails/emails.repository";
import { guardPersonalSend } from "@/server/modules/emails/send-guard";
import { gmailAccess, GmailNotConnected, listMailbox, readMail, sendGmail } from "@/server/modules/gmail/gmail.service";

const MESSAGE_ID = /^[a-zA-Z0-9]{8,40}$/;

const addressOf = (value: string) => (value.match(/<([^>]+)>/)?.[1] ?? value).split(",")[0].trim().toLowerCase();

async function gmailCall<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (err) {
    if (err instanceof GmailNotConnected) throw new HttpError(412, err.message, "gmail_not_connected");
    if (err instanceof GmailApiError && err.status === 404) throw new HttpError(404, "That email isn't in your Gmail any more.");
    if (err instanceof GmailApiError) {
      console.error("mailbox", err);
      throw new HttpError(502, "Gmail didn't answer. Try again in a minute.", "gmail_error");
    }
    throw err;
  }
}

async function needRead(userId: string) {
  if (!(await gmailAccess(userId)).canRead) throw new HttpError(412, "Allow inbox access in Settings to see your email here.", "gmail_not_connected");
}

export async function listMail(userId: string, opts: { pageToken?: string; q?: string }) {
  await needRead(userId);
  const { items, nextPageToken } = await gmailCall(() => listMailbox(userId, opts));
  return {
    nextPageToken,
    items: items.map((m) => ({
      id: m.id,
      threadId: m.threadId,
      from: m.from.replace(/\s*<[^>]+>\s*$/, "").replace(/^"|"$/g, "") || m.fromAddress,
      fromAddress: m.fromAddress,
      subject: m.subject,
      snippet: m.snippet,
      receivedAt: m.receivedAt,
      unread: m.labelIds.includes("UNREAD"),
    })),
  };
}

export async function openMail(userId: string, id: string) {
  if (!MESSAGE_ID.test(id)) throw new HttpError(404, "That email isn't in your Gmail.");
  await needRead(userId);
  return gmailCall(() => readMail(userId, id));
}

export async function replyToMail(userId: string, fromName: string, id: string, body: string) {
  const mail = await openMail(userId, id);
  const to = addressOf(mail.replyTo || mail.from);
  if (!to.includes("@")) throw new HttpError(400, "This email has no address to reply to.");
  await guardPersonalSend(userId, to);
  const subject = /^re:/i.test(mail.subject.trim()) ? mail.subject : `Re: ${mail.subject}`;
  await gmailCall(() => sendGmail(userId, { to, subject, body, fromName, threadId: mail.threadId, inReplyTo: mail.messageIdHeader ?? undefined }));
  return { sent: true, to };
}

export async function sendNewMail(userId: string, fromName: string, input: { to: string; subject: string; body: string }) {
  const to = input.to.trim().toLowerCase();
  await guardPersonalSend(userId, to);
  const emailId = await createPersonalEmail(userId, { toAddress: to, subject: input.subject, body: input.body });
  let res: Awaited<ReturnType<typeof sendGmail>>;
  try {
    res = await gmailCall(() => sendGmail(userId, { ...input, to, fromName }));
  } catch (err) {
    // The person still has the text in front of them, with the error under it.
    await deleteUnsentPersonalEmail(userId, emailId);
    throw err;
  }
  await markEmailSent(userId, emailId, { messageId: res.id, threadId: res.threadId });
  return { sent: true, to };
}
