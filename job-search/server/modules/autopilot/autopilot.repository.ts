import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { autopilotSettings, contacts, emails, jobAlertSources, jobPostings, type JobPortal } from "@/lib/db/schema";

export type AutopilotSettingsRow = typeof autopilotSettings.$inferSelect;
export type JobPostingRow = typeof jobPostings.$inferSelect;
export type JobPostingStatus = JobPostingRow["status"];

export async function findSettings(userId: string): Promise<AutopilotSettingsRow | null> {
  const [row] = await db.select().from(autopilotSettings).where(eq(autopilotSettings.userId, userId));
  return row ?? null;
}

export async function saveSettings(userId: string, patch: Partial<Omit<AutopilotSettingsRow, "userId" | "createdAt" | "updatedAt">>) {
  const [row] = await db
    .insert(autopilotSettings)
    .values({ userId, ...patch })
    .onConflictDoUpdate({ target: autopilotSettings.userId, set: { ...patch, updatedAt: new Date() } })
    .returning();
  return row;
}

/** Record an alert email once. Returns null if it was already processed. */
export async function insertSource(values: { userId: string; portal: JobPortal; gmailMessageId: string; jobsFound: number; parsedBy: "parser" | "ai" | "none" }) {
  const [row] = await db.insert(jobAlertSources).values(values).onConflictDoNothing().returning({ id: jobAlertSources.id });
  return row?.id ?? null;
}

/** Insert jobs, keeping the first copy of each (by dedupe hash). Returns the new rows. */
export async function insertPostings(rows: (typeof jobPostings.$inferInsert)[]) {
  if (!rows.length) return [];
  return db.insert(jobPostings).values(rows).onConflictDoNothing().returning();
}

export async function findPosting(userId: string, id: string) {
  const [row] = await db.select().from(jobPostings).where(and(eq(jobPostings.userId, userId), eq(jobPostings.id, id)));
  return row ?? null;
}

export async function updatePosting(userId: string, id: string, patch: Partial<Omit<JobPostingRow, "id" | "userId" | "createdAt">>) {
  const [row] = await db
    .update(jobPostings)
    .set(patch)
    .where(and(eq(jobPostings.userId, userId), eq(jobPostings.id, id)))
    .returning();
  return row ?? null;
}

/** Move a posting from one status to another, only if it's still in the first. */
export async function movePosting(userId: string, id: string, from: JobPostingStatus[], patch: Partial<Omit<JobPostingRow, "id" | "userId" | "createdAt">>) {
  const [row] = await db
    .update(jobPostings)
    .set(patch)
    .where(and(eq(jobPostings.userId, userId), eq(jobPostings.id, id), inArray(jobPostings.status, from)))
    .returning();
  return row ?? null;
}

/** Jobs that started using credits since `since` (the monthly and daily caps). */
export async function countProcessedSince(userId: string, since: Date) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(jobPostings)
    .where(and(eq(jobPostings.userId, userId), isNotNull(jobPostings.processedAt), gte(jobPostings.processedAt, since)));
  return row?.n ?? 0;
}

/** The review queue and history, newest first, with the draft's subject and send status. */
export async function listPostings(userId: string, statuses: JobPostingStatus[] | null, limit = 100) {
  return db
    .select({
      id: jobPostings.id,
      portal: jobPostings.portal,
      role: jobPostings.role,
      companyName: jobPostings.companyName,
      location: jobPostings.location,
      salaryMin: jobPostings.salaryMin,
      salaryMax: jobPostings.salaryMax,
      salaryPeriod: jobPostings.salaryPeriod,
      experienceMin: jobPostings.experienceMin,
      experienceMax: jobPostings.experienceMax,
      jobUrl: jobPostings.jobUrl,
      status: jobPostings.status,
      statusReason: jobPostings.statusReason,
      matchScore: jobPostings.matchScore,
      companyId: jobPostings.companyId,
      emailId: jobPostings.emailId,
      toAddress: emails.toAddress,
      subject: emails.subject,
      body: emails.body,
      emailStatus: emails.status,
      createdAt: jobPostings.createdAt,
    })
    .from(jobPostings)
    .leftJoin(emails, eq(emails.id, jobPostings.emailId))
    .where(and(eq(jobPostings.userId, userId), statuses ? inArray(jobPostings.status, statuses) : undefined))
    .orderBy(desc(jobPostings.createdAt))
    .limit(limit);
}

/** The company's best email contact found by the crawl (role addresses included). */
export async function findBestEmailContact(companyId: string) {
  const [row] = await db
    .select({ id: contacts.id, value: contacts.value })
    .from(contacts)
    .where(and(eq(contacts.companyId, companyId), eq(contacts.kind, "email"), eq(contacts.status, "active")))
    .orderBy(desc(contacts.confidence))
    .limit(1);
  return row ?? null;
}
