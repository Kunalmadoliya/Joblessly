import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { autopilotSettings, contacts, emails, inboxMessages, jobAlertSources, jobPostings, userProfiles, type AlertPortal } from "@/lib/db/schema";

export type AutopilotSettingsRow = typeof autopilotSettings.$inferSelect;
export type JobPostingRow = typeof jobPostings.$inferSelect;
export type JobPostingStatus = JobPostingRow["status"];

export async function findSettings(userId: string): Promise<AutopilotSettingsRow | null> {
  const [row] = await db.select().from(autopilotSettings).where(eq(autopilotSettings.userId, userId));
  return row ?? null;
}

export async function enableInboxSync(userId: string) {
  await db.insert(userProfiles).values({ userId, inboxSyncEnabled: true }).onConflictDoUpdate({ target: userProfiles.userId, set: { inboxSyncEnabled: true } });
}

export async function saveSettings(userId: string, patch: Partial<Omit<AutopilotSettingsRow, "userId" | "createdAt" | "updatedAt">>) {
  const [row] = await db
    .insert(autopilotSettings)
    .values({ userId, ...patch })
    .onConflictDoUpdate({ target: autopilotSettings.userId, set: { ...patch, updatedAt: new Date() } })
    .returning();
  return row;
}

export async function insertSource(values: { userId: string; portal: AlertPortal; gmailMessageId: string; jobsFound: number; parsedBy: "parser" | "ai" | "none" }) {
  const [row] = await db.insert(jobAlertSources).values(values).onConflictDoNothing().returning({ id: jobAlertSources.id });
  return row?.id ?? null;
}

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

export async function movePosting(userId: string, id: string, from: JobPostingStatus[], patch: Partial<Omit<JobPostingRow, "id" | "userId" | "createdAt">>) {
  const [row] = await db
    .update(jobPostings)
    .set(patch)
    .where(and(eq(jobPostings.userId, userId), eq(jobPostings.id, id), inArray(jobPostings.status, from)))
    .returning();
  return row ?? null;
}

export async function countProcessedSince(userId: string, since: Date) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(jobPostings)
    .where(and(eq(jobPostings.userId, userId), isNotNull(jobPostings.processedAt), gte(jobPostings.processedAt, since)));
  return row?.n ?? 0;
}

export async function findAlertMail(userId: string, gmailMessageId: string) {
  const [row] = await db
    .select({ fromDomain: inboxMessages.fromDomain })
    .from(inboxMessages)
    .where(and(eq(inboxMessages.userId, userId), eq(inboxMessages.gmailMessageId, gmailMessageId), eq(inboxMessages.category, "job_alert")));
  return row ?? null;
}

export async function listPostingsByHash(userId: string, hashes: string[]) {
  if (!hashes.length) return [];
  return db
    .select({ id: jobPostings.id, role: jobPostings.role, companyName: jobPostings.companyName, location: jobPostings.location, jobUrl: jobPostings.jobUrl })
    .from(jobPostings)
    .where(and(eq(jobPostings.userId, userId), inArray(jobPostings.dedupeHash, hashes)))
    .orderBy(desc(jobPostings.matchScore), jobPostings.companyName);
}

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

export async function findBestEmailContact(companyId: string) {
  const [row] = await db
    .select({ id: contacts.id, value: contacts.value })
    .from(contacts)
    .where(and(eq(contacts.companyId, companyId), eq(contacts.kind, "email"), eq(contacts.status, "active")))
    .orderBy(desc(contacts.confidence))
    .limit(1);
  return row ?? null;
}
