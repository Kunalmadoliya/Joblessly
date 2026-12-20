import "server-only";
import { and, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { emails, followUps, inboxMessages, pipelineEntries, replyEvents, suppressionList, userProfiles } from "@/lib/db/schema";

export type FollowUpRow = typeof followUps.$inferSelect;

/** The email Joblessly sent that started this Gmail thread (not a follow-up), if any. */
export async function findSentEmailInThread(userId: string, threadId: string) {
  const [row] = await db
    .select()
    .from(emails)
    .where(and(eq(emails.userId, userId), eq(emails.gmailThreadId, threadId), eq(emails.status, "sent")))
    .orderBy(sql`${emails.kind} = 'follow_up'`, emails.sentAt)
    .limit(1);
  return row ?? null;
}

/** Store a classified reply once. Returns false if this Gmail message was already handled. */
export async function insertReplyEvent(values: typeof replyEvents.$inferInsert) {
  const rows = await db.insert(replyEvents).values(values).onConflictDoNothing().returning({ id: replyEvents.id });
  return rows.length > 0;
}

/** Did a person (not an auto-reply) answer this email's thread? */
export async function hasHumanReply(userId: string, email: { id: string; gmailThreadId: string | null }) {
  const [reply] = await db
    .select({ id: replyEvents.id })
    .from(replyEvents)
    .where(and(eq(replyEvents.userId, userId), eq(replyEvents.emailId, email.id), ne(replyEvents.label, "auto_reply")))
    .limit(1);
  if (reply) return true;
  if (!email.gmailThreadId) return false;
  // Replies sorted before reply tracking was on, or without AI.
  const [msg] = await db
    .select({ id: inboxMessages.id })
    .from(inboxMessages)
    .where(
      and(
        eq(inboxMessages.userId, userId),
        eq(inboxMessages.gmailThreadId, email.gmailThreadId),
        eq(inboxMessages.category, "company_reply"),
        sql`coalesce(${inboxMessages.outcome}::text, '') <> 'auto_ack'`,
      ),
    )
    .limit(1);
  return Boolean(msg);
}

/** Schedule the one follow-up for this company. Returns null if one already exists. */
export async function insertFollowUp(values: { userId: string; companyId: string; originalEmailId: string; dueAt: Date }) {
  const [row] = await db.insert(followUps).values(values).onConflictDoNothing().returning();
  return row ?? null;
}

export async function findFollowUp(userId: string, id: string) {
  const [row] = await db.select().from(followUps).where(and(eq(followUps.userId, userId), eq(followUps.id, id)));
  return row ?? null;
}

/** Claim a scheduled follow-up so a retry or a second run never sends it twice. */
export async function claimFollowUp(userId: string, id: string) {
  const [row] = await db
    .update(followUps)
    .set({ status: "queued" })
    .where(and(eq(followUps.userId, userId), eq(followUps.id, id), eq(followUps.status, "scheduled")))
    .returning();
  return row ?? null;
}

export async function setFollowUp(userId: string, id: string, patch: Partial<Pick<FollowUpRow, "status" | "skipReason" | "followUpEmailId" | "dueAt">>) {
  await db.update(followUps).set(patch).where(and(eq(followUps.userId, userId), eq(followUps.id, id)));
}

export async function markFollowUpSentByEmail(userId: string, followUpEmailId: string) {
  await db.update(followUps).set({ status: "sent" }).where(and(eq(followUps.userId, userId), eq(followUps.followUpEmailId, followUpEmailId)));
}

/** Stop a follow-up that hasn't gone out yet. */
export async function cancelFollowUps(userId: string, companyId: string, reason: string) {
  await db
    .update(followUps)
    .set({ status: "skipped", skipReason: reason })
    .where(and(eq(followUps.userId, userId), eq(followUps.companyId, companyId), inArray(followUps.status, ["scheduled", "queued"])));
}

export async function findEntryStatus(userId: string, companyId: string) {
  const [row] = await db
    .select({ status: pipelineEntries.status })
    .from(pipelineEntries)
    .where(and(eq(pipelineEntries.userId, userId), eq(pipelineEntries.companyId, companyId)));
  return row?.status ?? null;
}

/** A follow-up email: sent through the same send path, in the original thread. */
export async function insertFollowUpEmail(values: { userId: string; companyId: string; toAddress: string; subject: string; body: string; gmailThreadId: string | null }) {
  const [row] = await db
    .insert(emails)
    .values({ ...values, status: "sending", kind: "follow_up" })
    .returning();
  return row;
}

export async function findSenderContact(userId: string) {
  const [row] = await db.select({ phone: userProfiles.phone }).from(userProfiles).where(eq(userProfiles.userId, userId));
  return { phone: row?.phone || null };
}

export async function listSuppression(userId: string) {
  return db
    .select({ id: suppressionList.id, email: suppressionList.email, reason: suppressionList.reason, createdAt: suppressionList.createdAt })
    .from(suppressionList)
    .where(eq(suppressionList.userId, userId))
    .orderBy(desc(suppressionList.createdAt));
}

export async function deleteSuppression(userId: string, id: string) {
  const rows = await db
    .delete(suppressionList)
    .where(and(eq(suppressionList.userId, userId), eq(suppressionList.id, id)))
    .returning({ id: suppressionList.id });
  return rows.length > 0;
}
