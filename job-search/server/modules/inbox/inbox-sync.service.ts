import { isBlocked } from "@/server/modules/account/account.repository";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, emails, inboxMessages, userProfiles } from "@/lib/db/schema";
import { remember } from "@/server/modules/memory/memory.service";
import { decide, type Decision } from "@/server/modules/inbox/classify";
import { addLabel, ensureLabel, getBodyText, GmailNotConnected, listRecentInbox, type InboxItem } from "@/server/modules/gmail/gmail.service";
import { mapPool } from "@/lib/pool";
import { keys } from "@/server/cache/keys";
import { tryLock } from "@/server/cache/redis-safe";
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

export type SyncResult = { status: "done" | "busy" | "off"; newMessages: number; replies: number };

const SYNC_LOCK_MS = 5 * 60_000;
const CLASSIFY_AT_ONCE = 5;

export async function syncInbox(userId: string, opts: { deadline?: number } = {}): Promise<SyncResult> {
  if (await isBlocked(userId)) return { status: "off", newMessages: 0, replies: 0 };
  const lock = await tryLock(keys.inboxSyncLock(userId), SYNC_LOCK_MS);
  if (lock.status === "held") return { status: "busy", newMessages: 0, replies: 0 };
  try {
    return await runSync(userId, opts.deadline ?? Number.POSITIVE_INFINITY);
  } finally {
    if (lock.status === "acquired") await lock.release();
  }
}

type SentInThread = Awaited<ReturnType<typeof findSentEmailInThread>>;
type Sorted = { m: InboxItem; sent: SentInThread | null; bounce: boolean; d: Decision; readBody: () => Promise<string> };

async function runSync(userId: string, deadline: number): Promise<SyncResult> {
  let listing;
  try {
    listing = await listRecentInbox(userId, 2, 50);
  } catch (err) {
    if (err instanceof GmailNotConnected) {
      if (err.missing !== "reconnect") await db.update(userProfiles).set({ inboxSyncEnabled: false }).where(eq(userProfiles.userId, userId));
      return { status: "off", newMessages: 0, replies: 0 };
    }
    throw err;
  }
  const { accessToken, items } = listing;
  const done = async (newMessages: number, replies: number): Promise<SyncResult> => {
    await db.update(userProfiles).set({ inboxLastSyncedAt: new Date() }).where(eq(userProfiles.userId, userId));
    if (newMessages) await publish(userId, { type: "inbox.synced", newMessages, companyReplies: replies, archived: 0 });
    return { status: "done", newMessages, replies };
  };
  if (!items.length) return done(0, 0);

  const seen = await db
    .select({ id: inboxMessages.gmailMessageId })
    .from(inboxMessages)
    .where(and(eq(inboxMessages.userId, userId), inArray(inboxMessages.gmailMessageId, items.map((i) => i.id))));
  const seenIds = new Set(seen.map((s) => s.id));
  const fresh = items.filter((m) => !seenIds.has(m.id)).sort((x, y) => x.receivedAt.getTime() - y.receivedAt.getTime());

  const sorted = await mapPool(fresh, CLASSIFY_AT_ONCE, async (m): Promise<Sorted | null> => {
    if (Date.now() > deadline) return null;
    let bodyText: Promise<string> | null = null;
    const readBody = () => (bodyText ??= getBodyText(accessToken, m.id));
    const sent = features.gmailSync() ? await findSentEmailInThread(userId, m.threadId) : null;
    const bounce = Boolean(sent && isBounceMessage(m));
    const d: Decision = bounce
      ? { category: "noise", outcome: null, confidence: 1, decidedBy: "thread", needsReview: false, companyId: sent?.companyId ?? null }
      : await decide(userId, m, readBody);
    return { m, sent, bounce, d, readBody };
  });

  let replyLabel: Promise<string> | null = null;
  let newCount = 0;
  let replies = 0;
  const tracking = await replyTrackingOn(userId);
  const autopilot = features.gmailSync() ? await activeAutopilot(userId) : null;

  for (const item of sorted) {
    if (!item) continue;
    const { m, sent, d, readBody } = item;
    const archived = !m.labelIds.includes("INBOX");
    if (item.bounce && sent) {
      await handleBounce(userId, sent);
      await recordMessage(userId, m, d, archived);
      newCount++;
      continue;
    }
    if (autopilot && d.category !== "company_reply") {
      const queued = await queueJobAlert(userId, m, autopilot).then(
        () => true,
        (err) => {
          console.error("inbox sync: job alert not queued", err);
          return false;
        },
      );
      if (!queued) continue;
    }
    if (d.category === "company_reply") {
      replies++;
      replyLabel ??= ensureLabel(accessToken, "Joblessly/Company replies");
      await replyLabel.then((id) => addLabel(accessToken, m.id, id)).catch(() => undefined);
    }
    await recordMessage(userId, m, d, archived);
    newCount++;

    if (d.category === "company_reply" && sent && tracking) {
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

  return done(newCount, replies);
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
