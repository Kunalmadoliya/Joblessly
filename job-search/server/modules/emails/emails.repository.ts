import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, emails, user } from "@/lib/db/schema";

// Database access for outreach emails. Every query is scoped by userId.

export type EmailRow = typeof emails.$inferSelect;

export async function findEmail(userId: string, id: string): Promise<EmailRow | null> {
  return (await db.query.emails.findFirst({ where: and(eq(emails.id, id), eq(emails.userId, userId)) })) ?? null;
}

/**
 * Save a draft. A redraft to the same company and address replaces the unsent
 * draft instead of piling up new ones.
 */
export async function upsertDraft(userId: string, companyId: string, toAddress: string, content: { subject: string; body: string }) {
  const existing = await db.query.emails.findFirst({
    where: and(eq(emails.userId, userId), eq(emails.companyId, companyId), eq(emails.toAddress, toAddress), eq(emails.status, "draft")),
  });
  const [row] = existing
    ? await db.update(emails).set(content).where(and(eq(emails.id, existing.id), eq(emails.userId, userId))).returning()
    : await db.insert(emails).values({ userId, companyId, toAddress, ...content }).returning();
  return row;
}

export async function markEmailSending(userId: string, id: string, content: { toAddress: string; subject: string; body: string }) {
  await db
    .update(emails)
    .set({ ...content, status: "sending", error: null })
    .where(and(eq(emails.id, id), eq(emails.userId, userId)));
}

export async function markEmailSent(userId: string, id: string, gmail: { messageId: string; threadId: string }) {
  await db
    .update(emails)
    .set({ status: "sent", gmailMessageId: gmail.messageId, gmailThreadId: gmail.threadId, sentAt: new Date(), error: null })
    .where(and(eq(emails.id, id), eq(emails.userId, userId)));
}

export async function markEmailFailed(userId: string, id: string, error: string) {
  await db
    .update(emails)
    .set({ status: "failed", error })
    .where(and(eq(emails.id, id), eq(emails.userId, userId)));
}

const listColumns = {
  id: emails.id,
  companyId: emails.companyId,
  companyName: companies.name,
  companyDomain: companies.domain,
  toAddress: emails.toAddress,
  subject: emails.subject,
  status: emails.status,
  error: emails.error,
  sentAt: emails.sentAt,
  updatedAt: emails.updatedAt,
};

/** The user's emails, newest change first, with the company each went to. */
export async function listEmails(userId: string, limit = 300) {
  return db
    .select(listColumns)
    .from(emails)
    .innerJoin(companies, eq(companies.id, emails.companyId))
    .where(eq(emails.userId, userId))
    .orderBy(desc(emails.updatedAt))
    .limit(limit);
}

/** One email in full, with its company. */
export async function findEmailDetail(userId: string, id: string) {
  const [row] = await db
    .select({ ...listColumns, body: emails.body, gmailThreadId: emails.gmailThreadId, createdAt: emails.createdAt })
    .from(emails)
    .innerJoin(companies, eq(companies.id, emails.companyId))
    .where(and(eq(emails.id, id), eq(emails.userId, userId)));
  return row ?? null;
}

/** Save edits to an email that hasn't gone out. Returns false if it's sending or sent. */
export async function updateUnsent(userId: string, id: string, content: { toAddress: string; subject: string; body: string }) {
  const rows = await db
    .update(emails)
    .set(content)
    .where(and(eq(emails.id, id), eq(emails.userId, userId), inArray(emails.status, ["draft", "failed"])))
    .returning({ id: emails.id });
  return rows.length > 0;
}

export async function findUserName(userId: string) {
  const row = await db.query.user.findFirst({ where: eq(user.id, userId), columns: { name: true } });
  return row?.name ?? "";
}
