import "server-only";
import { HttpError } from "@/lib/api";
import { currentPlan, usage } from "@/server/modules/billing/billing.service";
import { billingPeriod } from "@/server/modules/billing/periods";
import { gmailAccess } from "@/server/modules/gmail/gmail.service";
import { publish } from "@/server/realtime/publish";
import {
  addSuppression,
  claimSendSlot,
  countOutreachToAddress,
  countSentSince,
  findAutomationState,
  latestSends,
  logOutreach,
  markBounced,
  otherEmailContacts,
  pushNextSendSlot,
  sentToAddressSince,
  setAutomationPause,
  isSuppressed,
} from "./send-guard.repository";
import { checkContent, nextSendWindow, randomGapSeconds, SEND_RULES, shouldPauseForBounces } from "./send-rules";

// Every send goes through guardSend(): manual sends, follow-ups and Autopilot. The checks run
// in a fixed order and each failure says what to do next. A test makes sure no send path skips it.

export type SendKind = "manual" | "follow_up" | "autopilot";

export type SendRequest = {
  to: string;
  body: string;
  companyId: string;
  kind: SendKind;
  /** The email being sent, so it isn't counted against itself. */
  emailId?: string;
  /** The daily send was already reserved (in the worker), so don't check the daily cap again. */
  dailyReserved?: boolean;
};

const DAY = 86_400_000;
const isAutomated = (kind: SendKind) => kind !== "manual";

/** Throws an HttpError naming the first rule the send breaks. */
export async function guardSend(userId: string, req: SendRequest, now = new Date()): Promise<void> {
  // 1. Gmail is connected and accepting our access.
  if (!(await gmailAccess(userId)).canSend) throw new HttpError(412, "Connect Gmail before sending.", "gmail_not_connected");

  // 2. The plan's daily cap (resets at midnight IST).
  if (!req.dailyReserved) {
    const m = (await usage(userId)).meters.email;
    if (m.used >= m.limit) {
      throw new HttpError(402, `You've sent ${m.limit} emails today, the most your plan allows to keep your Gmail safe. Sending opens again at midnight.`, "daily_send_cap");
    }
  }

  // 3. At most N sends in any hour.
  const cap = billingPeriod(await currentPlan(userId, now), now).spec.hourlySendCap;
  const lastHour = await countSentSince(userId, new Date(now.getTime() - 3600_000), !req.dailyReserved);
  if (lastHour >= cap) throw new HttpError(429, `You've sent ${cap} emails in the last hour. Wait a little: sending many at once can get your Gmail flagged.`, "hourly_send_cap");

  // 4. The person asked not to be emailed again.
  if (await isSuppressed(userId, req.to)) {
    throw new HttpError(403, "This person asked not to get more emails from you, so we won't send it.", "suppressed");
  }

  // 5. No second email to the same address within 30 days (a follow-up is the exception).
  if (req.kind !== "follow_up" && (await sentToAddressSince(userId, req.to, new Date(now.getTime() - SEND_RULES.repeatDays * DAY), req.emailId))) {
    throw new HttpError(409, `You emailed ${req.to} in the last ${SEND_RULES.repeatDays} days. Wait before emailing them again, or try another contact.`, "recently_emailed");
  }

  // 6. At most 5 outreach emails to one address in 30 days, across all users.
  const since = new Date(now.getTime() - SEND_RULES.perContactDays * DAY);
  if ((await countOutreachToAddress(req.to, since)) >= SEND_RULES.perContactCap) {
    const next = (await otherEmailContacts(req.companyId, req.to, since)).find((c) => c.recent < SEND_RULES.perContactCap);
    throw new HttpError(
      409,
      `This contact is getting many applications. Try another contact${next ? `: ${next.value}` : " at this company"}.`,
      "contact_busy",
    );
  }

  // Content: plain text, one link, no shorteners.
  const content = checkContent(req.body);
  if (content.length) throw new HttpError(400, content[0], "content_rule");

  // 7 and 8. Automation that's paused waits; quiet hours and pacing are handled by planAutomatedSend().
  if (isAutomated(req.kind)) {
    const { pausedUntil } = await findAutomationState(userId);
    if (pausedUntil && pausedUntil > now) throw new HttpError(423, "Automated sending is paused for now to protect your Gmail.", "automation_paused");
  }
}

/**
 * When an automated send may go out: the next free slot (a random 60 to 240 second gap after
 * the last one), moved out of quiet hours (10 pm to 7 am IST) and past any pause. Never dropped.
 */
export async function planAutomatedSend(userId: string, now = new Date(), rand = Math.random()): Promise<Date> {
  let slot = await claimSendSlot(userId, randomGapSeconds(rand));
  if (slot < now) slot = now;
  const { pausedUntil } = await findAutomationState(userId);
  if (pausedUntil && pausedUntil > slot) slot = pausedUntil;
  const allowed = nextSendWindow(slot);
  if (allowed.getTime() !== slot.getTime()) await pushNextSendSlot(userId, allowed);
  return allowed;
}

/** After a successful send: count it toward the per-contact cap. */
export async function recordSent(userId: string, email: { id: string; toAddress: string; companyId: string }) {
  await logOutreach({ address: email.toAddress, userId, emailId: email.id, companyId: email.companyId });
}

/** Pause automated sending for 24 hours and tell the user why. */
export async function pauseAutomation(userId: string, reason: string, now = new Date()) {
  const until = new Date(now.getTime() + SEND_RULES.pauseMs);
  await setAutomationPause(userId, until, reason);
  await publish(userId, { type: "automation.paused", until: until.toISOString(), reason });
  return until;
}

/** Lift a pause (the 24 hours ended, or the user resumed it). */
export async function resumeAutomation(userId: string) {
  await setAutomationPause(userId, null, null);
}

/**
 * An email bounced (from the send result for this user's own email). Marks it, and pauses
 * automation when 2 of the last 10 sends bounced. Never reads mailbox content.
 */
export async function recordBounce(userId: string, emailId: string, now = new Date()) {
  const row = await markBounced(userId, emailId);
  if (!row) return { paused: false };
  await addSuppression(userId, row.toAddress, "bounced");
  if (shouldPauseForBounces(await latestSends(userId, SEND_RULES.bounceWindow))) {
    await pauseAutomation(userId, "Several recent emails bounced. Check your contacts before sending more.", now);
    return { paused: true };
  }
  return { paused: false };
}
