import { and, desc, eq, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, emails, user, userProfiles } from "@/lib/db/schema";
import { fullName } from "@/lib/email-closing";

export type EmailRow = typeof emails.$inferSelect;
export type CompanyEmailRow = EmailRow & { companyId: string };
export const hasCompany = (e: EmailRow): e is CompanyEmailRow => e.companyId !== null;

export async function findEmail(userId: string, id: string): Promise<EmailRow | null> {
  return (await db.query.emails.findFirst({ where: and(eq(emails.id, id), eq(emails.userId, userId)) })) ?? null;
}

const UNSENT = ["draft", "failed"] as const;
export const isUnsent = (e: Pick<EmailRow, "status">) => e.status === "draft" || e.status === "failed";

export async function findOpenDraft(userId: string, companyId: string, toAddress: string) {
  return (
    (await db.query.emails.findFirst({
      where: and(eq(emails.userId, userId), eq(emails.companyId, companyId), eq(emails.toAddress, toAddress), eq(emails.status, "draft")),
    })) ?? null
  );
}

export async function claimFreeRegeneration(userId: string, emailId: string, freeLimit: number) {
  const rows = await db
    .update(emails)
    .set({ regenerations: sql`${emails.regenerations} + 1` })
    .where(and(eq(emails.id, emailId), eq(emails.userId, userId), inArray(emails.status, UNSENT), lt(emails.regenerations, freeLimit)))
    .returning({ id: emails.id });
  return rows.length > 0;
}

export async function returnFreeRegeneration(userId: string, emailId: string) {
  await db
    .update(emails)
    .set({ regenerations: sql`greatest(${emails.regenerations} - 1, 0)` })
    .where(and(eq(emails.id, emailId), eq(emails.userId, userId)));
}

type DraftContent = { subject: string; body: string; usedFacts?: string[]; skippedBecauseMissing?: string[] };

/** Null when the email was sent, or is being sent, while AI was writing. */
export async function rewriteEmail(userId: string, id: string, content: DraftContent) {
  const [row] = await db
    .update(emails)
    .set({ ...content, aiBody: content.body })
    .where(and(eq(emails.id, id), eq(emails.userId, userId), inArray(emails.status, UNSENT)))
    .returning();
  return row ?? null;
}

export async function upsertDraft(
  userId: string,
  companyId: string,
  toAddress: string,
  content: DraftContent & { kind?: "manual" | "autopilot" },
) {
  const existing = await db.query.emails.findFirst({
    where: and(eq(emails.userId, userId), eq(emails.companyId, companyId), eq(emails.toAddress, toAddress), eq(emails.status, "draft")),
  });
  const draft = { ...content, aiBody: content.body };
  const [row] = existing
    ? await db.update(emails).set(draft).where(and(eq(emails.id, existing.id), eq(emails.userId, userId))).returning()
    : await db.insert(emails).values({ userId, companyId, toAddress, ...draft }).returning();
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

/** An email written from scratch. It is saved before Gmail gets it, so a sent email always has a record. */
export async function createPersonalEmail(userId: string, content: { toAddress: string; subject: string; body: string }) {
  const [row] = await db.insert(emails).values({ userId, ...content, status: "sending" }).returning({ id: emails.id });
  return row.id;
}

export async function deleteUnsentPersonalEmail(userId: string, id: string) {
  await db.delete(emails).where(and(eq(emails.id, id), eq(emails.userId, userId), isNull(emails.companyId), eq(emails.status, "sending")));
}

/** What the user sent, newest first, to learn how they write. Follow-ups are left out: AI writes those. */
export async function recentSentEmails(userId: string, limit: number) {
  return db
    .select({ id: emails.id, body: emails.body, aiBody: emails.aiBody, companyId: emails.companyId, companyName: companies.name })
    .from(emails)
    .leftJoin(companies, eq(companies.id, emails.companyId))
    .where(and(eq(emails.userId, userId), eq(emails.status, "sent"), ne(emails.kind, "follow_up")))
    .orderBy(desc(emails.sentAt))
    .limit(limit);
}

const listColumns = {
  id: emails.id,
  companyId: emails.companyId,
  companyName: sql<string>`coalesce(${companies.name}, ${emails.toAddress})`,
  companyDomain: companies.domain,
  toAddress: emails.toAddress,
  subject: emails.subject,
  status: emails.status,
  error: emails.error,
  sentAt: emails.sentAt,
  updatedAt: emails.updatedAt,
};

export async function listEmails(userId: string, limit = 300) {
  return db
    .select(listColumns)
    .from(emails)
    .leftJoin(companies, eq(companies.id, emails.companyId))
    .where(eq(emails.userId, userId))
    .orderBy(desc(emails.updatedAt))
    .limit(limit);
}

export async function findEmailDetail(userId: string, id: string) {
  const [row] = await db
    .select({ ...listColumns, body: emails.body, usedFacts: emails.usedFacts, gmailThreadId: emails.gmailThreadId, createdAt: emails.createdAt })
    .from(emails)
    .leftJoin(companies, eq(companies.id, emails.companyId))
    .where(and(eq(emails.id, id), eq(emails.userId, userId)));
  return row ?? null;
}

export async function updateUnsent(userId: string, id: string, content: { toAddress: string; subject: string; body: string }) {
  const rows = await db
    .update(emails)
    .set(content)
    .where(and(eq(emails.id, id), eq(emails.userId, userId), inArray(emails.status, UNSENT)))
    .returning({ id: emails.id });
  return rows.length > 0;
}

/** The user's full name, the one every email uses. */
export async function findUserName(userId: string) {
  const [row] = await db
    .select({ name: user.name, signature: userProfiles.signature })
    .from(user)
    .leftJoin(userProfiles, eq(userProfiles.userId, user.id))
    .where(eq(user.id, userId));
  return fullName(row?.name ?? "", row?.signature ?? "");
}
