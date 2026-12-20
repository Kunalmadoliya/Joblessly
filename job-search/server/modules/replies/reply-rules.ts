// Pure rules for replies, bounces and the automatic follow-up. No database here, so every
// rule is unit tested.
import type { ReplyLabel } from "@/server/integrations/openai";
import type { PipelineStatus } from "@/server/modules/pipeline/transitions";

export const FOLLOW_UP_DAYS = 3;
const DAY = 86_400_000;

type MailLike = { fromAddress: string; subject: string; headers?: Record<string, string> };

/** A delivery-failure notice from Gmail or the receiving server, not a person. */
export function isBounceMessage(m: MailLike): boolean {
  const local = m.fromAddress.toLowerCase().split("@")[0] ?? "";
  if (local === "mailer-daemon" || local === "postmaster") return true;
  return /delivery status notification \(failure\)|undeliverable|mail delivery (failed|subsystem)|delivery has failed|returned mail|address not found/i.test(m.subject);
}

export type ReplyActions = {
  /** Move the company here (null: leave it). */
  status: PipelineStatus | null;
  /** Add the sender to the user's suppression list, with this reason. */
  suppress: "unsubscribe" | "not_hiring" | "rejected" | null;
  /** Stop a pending follow-up. */
  cancelFollowUp: boolean;
  /** Tell the user now. */
  notify: boolean;
};

/** What a reply label changes. Auto-replies change nothing, so the follow-up timer keeps running. */
export function actionsForLabel(label: ReplyLabel): ReplyActions {
  switch (label) {
    case "interested":
    case "asks_for_details":
    case "asks_for_call":
    case "interview_scheduled":
      return { status: "awaiting", suppress: null, cancelFollowUp: true, notify: true };
    case "not_hiring":
      return { status: "rejected", suppress: "not_hiring", cancelFollowUp: true, notify: true };
    case "rejected":
      return { status: "rejected", suppress: "rejected", cancelFollowUp: true, notify: true };
    case "unsubscribe":
      return { status: null, suppress: "unsubscribe", cancelFollowUp: true, notify: false };
    case "auto_reply":
      return { status: null, suppress: null, cancelFollowUp: false, notify: false };
    case "other":
      return { status: null, suppress: null, cancelFollowUp: true, notify: true };
  }
}

export const REPLY_LABEL_TEXT: Record<ReplyLabel, string> = {
  interested: "they're interested",
  asks_for_details: "they asked for details",
  asks_for_call: "they asked for a call",
  interview_scheduled: "they set up an interview",
  not_hiring: "they aren't hiring",
  rejected: "they declined",
  auto_reply: "automatic reply",
  unsubscribe: "they asked not to be emailed",
  other: "they replied",
};

/**
 * A date the reply mentions, if it's a real future time within 6 months. Anything vaguer
 * is ignored: we never guess a date.
 */
export function parseReplyDate(value: string | null | undefined, now = new Date()): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getTime() <= now.getTime() || d.getTime() > now.getTime() + 183 * DAY) return null;
  return d;
}

/** Remind the user an hour before the time they were given (or now, if that's sooner). */
export function reminderMinutes(at: Date, now = new Date()): number {
  return Math.max(1, Math.round((at.getTime() - now.getTime()) / 60_000) - 60);
}

export const followUpDueAt = (sentAt: Date) => new Date(sentAt.getTime() + FOLLOW_UP_DAYS * DAY);

export type FollowUpState = {
  /** Replies in the thread, other than auto-replies. */
  replied: boolean;
  bounced: boolean;
  suppressed: boolean;
  entryStatus: PipelineStatus | null;
  /** Gmail sync was turned off, or the plan no longer has follow-ups. */
  allowed: boolean;
};

/** Why the follow-up must not go out, or null to send it. */
export function followUpSkipReason(s: FollowUpState): string | null {
  if (!s.allowed) return "Follow-ups are off for this account.";
  if (s.replied) return "They replied.";
  if (s.bounced) return "The first email bounced.";
  if (s.suppressed) return "They asked not to be emailed.";
  if (s.entryStatus === "rejected" || s.entryStatus === "selected") return "This company already decided.";
  return null;
}

export const followUpSubject = (subject: string) => (/^re:/i.test(subject.trim()) ? subject.trim() : `Re: ${subject.trim()}`);

/** Used when AI is off or its line fails the checks. 40 to 60 words, no pressure. */
export function templateFollowUp(subject: string): string {
  const about = subject.replace(/^re:\s*/i, "").replace(/\s*\|.*$/, "").replace(/^application:\s*/i, "").trim();
  return `I wanted to follow up on my earlier email about ${about || "a role on your team"}. I'm still very interested and would be glad to share more about my work or answer any questions. Have you had a chance to look at it? Thank you for your time.`;
}

/** A follow-up line we can send: 25 to 70 words, plain text, no link, no pressure phrases. */
export function followUpLineOk(body: string): boolean {
  const words = body.trim().split(/\s+/).filter(Boolean).length;
  if (words < 25 || words > 70) return false;
  if (/https?:\/\/|www\.|<[a-z]/i.test(body)) return false;
  return !/just checking in|!|hope this (email )?finds you|esteemed|passionate|kindly revert/i.test(body);
}

/** The full follow-up: greeting, the line, sign-off with the name and phone exactly as stored. */
export function composeFollowUp(line: string, sender: { name: string; phone: string | null }, recipientName: string | null): string {
  const greeting = recipientName ? `Hello ${recipientName},` : "Hello Sir/Ma'am,";
  const sign = ["Thank you,", sender.name, sender.phone].filter(Boolean).join("\n");
  return `${greeting}\n\n${line.trim()}\n\n${sign}`;
}
