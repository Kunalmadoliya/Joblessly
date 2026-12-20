
import { isBlocked } from "@/server/modules/account/account.repository";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, emails, inboxMessages, userProfiles } from "@/lib/db/schema";
import { remember } from "@/server/modules/memory/memory.service";
import { decide, type Decision } from "@/server/modules/inbox/classify";
import { addLabel, archiveWithLabel, ensureLabel, getBodyText, GmailNotConnected, listRecentInbox, type InboxItem } from "@/server/modules/gmail/gmail.service";
import { ensureEntry, logActivity, moveEntry } from "@/server/modules/pipeline/pipeline.service";
import { autoMoveAllowed, statusForReply } from "@/server/modules/pipeline/transitions";
import { findEntry } from "@/server/modules/pipeline/pipeline.repository";
import { publish } from "@/server/realtime/publish";
import { features } from "@/lib/env";
import { findSentEmailInThread } from "@/server/modules/replies/replies.repository";
import { handleBounce, handleReply, replyTrackingOn } from "@/server/modules/replies/replies.service";
import { isBounceMessage } from "@/server/modules/replies/reply-rules";
import { activeAutopilot, queueJobAlert } from "@/server/modules/autopilot/autopilot.service";


const OUTCOME_TEXT: Record<string, string> = {
  selected: "they selected you",
  rejected: "they declined",
  interview: "they invited you to interview",
  assessment: "they sent an assessment",
  info_request: "they asked for more details",
  auto_ack: "automatic acknowledgement",
  other: "they replied",
};

/** Read recent Gmail, classify each new message, and move board entries on company replies. */
export async function syncInbox(userId: string) {
  // A sync queued before the account was blocked does nothing.
  if (await isBlocked(userId)) return;
  let listing;
  try {
    listing = await listRecentInbox(userId, 2, 50);
  } catch (err) {
    if (err instanceof GmailNotConnected) {
      // Access was removed: stop syncing. If Google just stopped accepting the token,
      // keep sync on so it resumes by itself once the user reconnects.
      if (err.missing !== "reconnect") await db.update(userProfiles).set({ inboxSyncEnabled: false }).where(eq(userProfiles.userId, userId));
      return;
    }
    throw err;
  }
  const { accessToken, items } = listing;
  if (!items.length) return;

  const seen = await db
    .select({ id: inboxMessages.gmailMessageId })
    .from(inboxMessages)
    .where(and(eq(inboxMessages.userId, userId), inArray(inboxMessages.gmailMessageId, items.map((i) => i.id))));
  const seenIds = new Set(seen.map((s) => s.id));

  let noiseLabel: string | null = null;
  let replyLabel: string | null = null;
  let newCount = 0;
  let replies = 0;
  let archived = 0;
  const tracking = await replyTrackingOn(userId);
  const autopilot = await activeAutopilot(userId);

  for (const m of items) {
    if (seenIds.has(m.id)) continue;
    newCount++;
    // The body is read at most once, only while processing, and never stored.
    let bodyText: Promise<string> | null = null;
    const readBody = () => (bodyText ??= getBodyText(accessToken, m.id));

    // Behind GMAIL_SYNC_ENABLED: replies and bounces in threads this user started.
    const sent = features.gmailSync() ? await findSentEmailInThread(userId, m.threadId) : null;
    if (sent && isBounceMessage(m)) {
      await handleBounce(userId, sent);
      await recordMessage(userId, m, { category: "noise", outcome: null, confidence: 1, decidedBy: "thread", needsReview: false, companyId: sent.companyId }, !m.labelIds.includes("INBOX"));
      continue;
    }

    const d = await decide(userId, m, readBody);

    let isArchived = !m.labelIds.includes("INBOX");
    if (d.category === "noise" && !isArchived && !d.needsReview) {
      noiseLabel ??= await ensureLabel(accessToken, "Joblessly/Sorted out");
      await archiveWithLabel(accessToken, m.id, noiseLabel);
      isArchived = true;
      archived++;
    }
    if (d.category === "company_reply") {
      replies++;
      replyLabel ??= await ensureLabel(accessToken, "Joblessly/Company replies");
      await addLabel(accessToken, m.id, replyLabel).catch(() => undefined);
    }

    await recordMessage(userId, m, d, isArchived);
    // Job Alert Autopilot: alerts from the portals the user picked (only their extracted jobs are kept).
    if (autopilot && d.category !== "company_reply") await queueJobAlert(userId, m, autopilot);

    if (d.category === "company_reply" && sent && tracking) {
      // Reply tracking: labelled, stored once (label and summary only), and acted on.
      const { label } = await handleReply(userId, m, sent, readBody, d.outcome);
      if (label && label !== "auto_reply" && d.outcome !== "auto_ack") await rememberOutcome(userId, sent.companyId, d.outcome ?? "other").catch(() => undefined);
    } else if (d.category === "company_reply" && d.companyId && d.outcome && !d.needsReview) {
      const entryId = await ensureEntry(userId, d.companyId);
      await logActivity(userId, entryId, "email_received", `Reply from ${m.fromAddress}: "${m.subject}"`, { outcome: d.outcome });
      const target = statusForReply(d.outcome);
      const entry = await findEntry(userId, entryId);
      if (target && entry && autoMoveAllowed(entry.status, target)) await moveEntry(userId, entryId, target, OUTCOME_TEXT[d.outcome]);
      if (d.outcome !== "auto_ack") await rememberOutcome(userId, d.companyId, d.outcome).catch(() => undefined);
    }
  }

  await db.update(userProfiles).set({ inboxLastSyncedAt: new Date() }).where(eq(userProfiles.userId, userId));
  if (newCount) await publish(userId, { type: "inbox.synced", newMessages: newCount, companyReplies: replies, archived });
}

async function recordMessage(
  userId: string,
  m: InboxItem,
  d: Pick<Decision, "category" | "outcome" | "confidence" | "decidedBy" | "needsReview" | "companyId">,
  archived: boolean,
) {
  await db
    .insert(inboxMessages)
    .values({
      userId,
      gmailMessageId: m.id,
      gmailThreadId: m.threadId,
      fromAddress: m.fromAddress || m.from,
      fromDomain: m.fromDomain,
      subject: m.subject,
      snippet: m.snippet,
      receivedAt: m.receivedAt,
      category: d.category,
      outcome: d.outcome,
      confidence: d.confidence,
      decidedBy: d.decidedBy,
      needsReview: d.needsReview,
      archived,
      companyId: d.companyId,
    })
    .onConflictDoNothing();
}

const OUTCOME_MEMORY: Record<string, string> = {
  interview: "got an interview",
  assessment: "got an assessment",
  selected: "led to an offer",
  rejected: "was rejected",
  info_request: "got a request for more details",
  other: "got a reply",
};

async function rememberOutcome(userId: string, companyId: string, outcome: string) {
  const [company, sent] = await Promise.all([
    db.query.companies.findFirst({ where: eq(companies.id, companyId), columns: { name: true, industry: true } }),
    db.query.emails.findFirst({ where: and(eq(emails.userId, userId), eq(emails.companyId, companyId), eq(emails.status, "sent")), orderBy: desc(emails.sentAt) }),
  ]);
  if (!company || !sent) return;
  const what = OUTCOME_MEMORY[outcome] ?? "got a reply";
  await remember(userId, [{ content: `Cold email "${sent.subject}" to ${company.name}${company.industry ? ` (${company.industry})` : ""} ${what}.`, source: "outcome" }]);
}
