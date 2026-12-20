import "server-only";
import { HttpError } from "@/lib/api";
import { features } from "@/lib/env";
import { inngest } from "@/server/inngest/client";
import { emailSendApproved, followUpScheduled } from "@/server/inngest/events";
import { aiEnabled, classifyReply, writeFollowUp, type ReplyLabel, type ReplyVerdict } from "@/server/integrations/openai";
import type { InboxItem } from "@/server/integrations/gmail-api";
import { hasFeature, refund, spend } from "@/server/modules/billing/billing.service";
import { scheduleCallback } from "@/server/modules/callbacks/callbacks.service";
import type { EmailRow } from "@/server/modules/emails/emails.repository";
import { findEmail, findUserName } from "@/server/modules/emails/emails.repository";
import { guardSend, recordBounce } from "@/server/modules/emails/send-guard";
import { addSuppression, isSuppressed, otherEmailContacts } from "@/server/modules/emails/send-guard.repository";
import { SEND_RULES } from "@/server/modules/emails/send-rules";
import { ensureEntry, logActivity, moveEntry } from "@/server/modules/pipeline/pipeline.service";
import { findEntry } from "@/server/modules/pipeline/pipeline.repository";
import { autoMoveAllowed, type ReplyOutcome } from "@/server/modules/pipeline/transitions";
import { publish } from "@/server/realtime/publish";
import {
  cancelFollowUps,
  deleteSuppression,
  listSuppression,
  claimFollowUp,
  findEntryStatus,
  findFollowUp,
  findSenderContact,
  hasHumanReply,
  insertFollowUp,
  insertFollowUpEmail,
  insertReplyEvent,
  markFollowUpSentByEmail,
  setFollowUp,
} from "./replies.repository";
import {
  actionsForLabel,
  composeFollowUp,
  followUpDueAt,
  followUpLineOk,
  followUpSkipReason,
  followUpSubject,
  parseReplyDate,
  reminderMinutes,
  REPLY_LABEL_TEXT,
  templateFollowUp,
} from "./reply-rules";

// Replies, bounces and the one automatic follow-up, all behind GMAIL_SYNC_ENABLED.
// Only the label, a short summary and the extracted fields are stored: never the mail body.
// Nothing here writes to the shared companies or contacts tables.

/** Reply tracking runs for this user: the flag is on and the plan includes it. */
export async function replyTrackingOn(userId: string) {
  return features.gmailSync() && (await hasFeature(userId, "replyTracking"));
}

async function followUpsOn(userId: string) {
  return features.gmailSync() && (await hasFeature(userId, "autoFollowUp"));
}

/** When AI is off or fails, the inbox sorter's outcome is the best guess we have. */
const LABEL_FOR_OUTCOME: Record<ReplyOutcome, ReplyLabel> = {
  selected: "interested",
  interview: "interview_scheduled",
  assessment: "asks_for_details",
  info_request: "asks_for_details",
  rejected: "rejected",
  auto_ack: "auto_reply",
  other: "other",
};

/**
 * A delivery failure for an email this user sent: mark it, stop its follow-up and suggest
 * another contact at the company. Only the user's own records change.
 */
export async function handleBounce(userId: string, sent: EmailRow) {
  const { paused } = await recordBounce(userId, sent.id);
  await cancelFollowUps(userId, sent.companyId, "The first email bounced.");
  const since = new Date(Date.now() - SEND_RULES.perContactDays * 86_400_000);
  const next = (await otherEmailContacts(sent.companyId, sent.toAddress, since)).find((c) => c.recent < SEND_RULES.perContactCap);
  const entryId = await ensureEntry(userId, sent.companyId);
  await logActivity(
    userId,
    entryId,
    "email_received",
    `Your email to ${sent.toAddress} bounced.${next ? ` Try ${next.value} instead.` : " Try another contact at this company."}`,
    { bounced: true, emailId: sent.id },
  );
  return { paused, nextContact: next?.value ?? null };
}

/**
 * A reply in a thread this user started. Classifies it, stores the label and summary once
 * (a second sync of the same message does nothing) and applies the label's actions.
 */
export async function handleReply(
  userId: string,
  m: InboxItem,
  sent: EmailRow,
  readBody: () => Promise<string>,
  fallbackOutcome: ReplyOutcome | null,
): Promise<{ handled: boolean; label: ReplyLabel | null }> {
  let verdict: ReplyVerdict;
  if (aiEnabled()) {
    const body = await readBody().catch(() => m.snippet);
    verdict = await classifyReply({ from: m.from, subject: m.subject, body }).catch(() => fallbackVerdict(fallbackOutcome));
  } else {
    verdict = fallbackVerdict(fallbackOutcome);
  }

  const inserted = await insertReplyEvent({
    userId,
    emailId: sent.id,
    companyId: sent.companyId,
    gmailMessageId: m.id,
    label: verdict.label,
    summary: verdict.summary.slice(0, 200),
    extracted: verdict.extracted,
  });
  if (!inserted) return { handled: true, label: null };

  const actions = actionsForLabel(verdict.label);
  if (actions.cancelFollowUp) await cancelFollowUps(userId, sent.companyId, `Reply: ${REPLY_LABEL_TEXT[verdict.label]}.`);
  // The person who wrote back asked to stop, or said no: never email them again.
  if (actions.suppress) await addSuppression(userId, m.fromAddress || sent.toAddress, actions.suppress);
  if (actions.suppress && m.fromAddress && m.fromAddress !== sent.toAddress.toLowerCase()) {
    await addSuppression(userId, sent.toAddress, actions.suppress);
  }
  if (verdict.label === "auto_reply") return { handled: true, label: verdict.label };

  const entryId = await ensureEntry(userId, sent.companyId);
  await logActivity(userId, entryId, "email_received", `Reply from ${m.fromAddress}: ${verdict.summary || REPLY_LABEL_TEXT[verdict.label]}`, {
    label: verdict.label,
  });
  if (actions.status) {
    const entry = await findEntry(userId, entryId);
    if (entry && autoMoveAllowed(entry.status, actions.status)) await moveEntry(userId, entryId, actions.status, REPLY_LABEL_TEXT[verdict.label]);
  }
  const at = parseReplyDate(verdict.extracted.date_time);
  if (at) {
    const when = at.toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
    await scheduleCallback(userId, entryId, reminderMinutes(at), `${REPLY_LABEL_TEXT[verdict.label]}: ${when}`);
  }
  if (actions.notify) await publish(userId, { type: "reply.received", companyId: sent.companyId, label: verdict.label, summary: verdict.summary });
  return { handled: true, label: verdict.label };
}

function fallbackVerdict(outcome: ReplyOutcome | null): ReplyVerdict {
  return { label: LABEL_FOR_OUTCOME[outcome ?? "other"], summary: "", extracted: { phone: null, date_time: null, link: null, action_needed: null } };
}

/** After a first email goes out: plan its one follow-up, 3 days later. Does nothing when off. */
export async function scheduleFollowUp(userId: string, email: Pick<EmailRow, "id" | "companyId" | "kind">, sentAt = new Date()) {
  if (email.kind === "follow_up" || !(await followUpsOn(userId))) return null;
  const row = await insertFollowUp({ userId, companyId: email.companyId, originalEmailId: email.id, dueAt: followUpDueAt(sentAt) });
  if (!row) return null;
  await inngest.send(followUpScheduled.create({ followUpId: row.id, userId, dueAt: row.dueAt.toISOString() }, { id: `followup-${row.id}` }));
  return row;
}

/** The follow-up email went out. */
export const followUpSent = (userId: string, emailId: string) => markFollowUpSentByEmail(userId, emailId);

/**
 * The follow-up is due. Checks every skip condition again, writes the email and queues it
 * through the normal send path (send guard, pacing, quiet hours, opt-out footer).
 */
export async function runFollowUp(userId: string, followUpId: string): Promise<{ status: "sent" | "skipped" | "waiting"; reason?: string }> {
  const fu = await findFollowUp(userId, followUpId);
  if (!fu || fu.status !== "scheduled") return { status: "skipped", reason: "Already handled." };
  if (fu.dueAt > new Date()) return { status: "waiting" };
  const original = await findEmail(userId, fu.originalEmailId);
  if (!original || original.status !== "sent") return skip(userId, fu.id, "The first email wasn't sent.");

  const reason = followUpSkipReason({
    allowed: await followUpsOn(userId),
    replied: await hasHumanReply(userId, original),
    bounced: Boolean(original.bouncedAt),
    suppressed: await isSuppressed(userId, original.toAddress),
    entryStatus: await findEntryStatus(userId, original.companyId),
  });
  if (reason) return skip(userId, fu.id, reason);
  if (!(await claimFollowUp(userId, fu.id))) return { status: "skipped", reason: "Already handled." };

  const [name, contact] = await Promise.all([findUserName(userId), findSenderContact(userId)]);
  const body = composeFollowUp(await followUpLine(original, name), { name, phone: contact.phone }, null);
  const subject = followUpSubject(original.subject);

  try {
    await guardSend(userId, { to: original.toAddress, body, companyId: original.companyId, kind: "follow_up" });
  } catch (err) {
    if (err instanceof HttpError) return skip(userId, fu.id, err.message);
    throw err;
  }
  let periodKey: string;
  try {
    periodKey = await spend(userId, "email");
  } catch (err) {
    if (err instanceof HttpError) return skip(userId, fu.id, err.message);
    throw err;
  }
  try {
    const email = await insertFollowUpEmail({ userId, companyId: original.companyId, toAddress: original.toAddress, subject, body, gmailThreadId: original.gmailThreadId });
    await setFollowUp(userId, fu.id, { followUpEmailId: email.id });
    await inngest.send(emailSendApproved.create({ emailId: email.id, userId, periodKey, attachResume: false }, { id: `send-${email.id}` }));
  } catch (err) {
    await refund(userId, periodKey);
    await setFollowUp(userId, fu.id, { status: "scheduled" });
    throw err;
  }
  return { status: "sent" };
}

async function skip(userId: string, id: string, reason: string) {
  await setFollowUp(userId, id, { status: "skipped", skipReason: reason });
  return { status: "skipped" as const, reason };
}

/** One AI line from the first email's facts, or the template when AI is off or the line fails the checks. */
async function followUpLine(original: EmailRow, name: string) {
  if (!aiEnabled()) return templateFollowUp(original.subject);
  const out = await writeFollowUp({ subject: original.subject, usedFacts: original.usedFacts ?? [], name }).catch(() => null);
  return out && followUpLineOk(out.body) ? out.body.trim() : templateFollowUp(original.subject);
}

/** The people this user won't email again (opt-outs, "not hiring", bounces). */
export const listSuppressed = (userId: string) => listSuppression(userId);

/** Remove someone from the list, so they can be emailed again. */
export async function removeSuppressed(userId: string, id: string) {
  if (!(await deleteSuppression(userId, id))) throw new HttpError(404, "That address isn't on your list.");
  return { removed: true };
}
