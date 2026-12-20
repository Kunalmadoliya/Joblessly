import { and, desc, eq, inArray, isNotNull, lt, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { resumes } from "@/lib/db/schema";

// Database access for resumes. Every query is scoped by userId.

export type ResumeRow = typeof resumes.$inferSelect;
type ResumeUpdate = Partial<Omit<typeof resumes.$inferInsert, "id" | "userId">>;

export async function createResume(userId: string, values: { fileName: string; mime: string; sizeBytes: number }) {
  const [row] = await db.insert(resumes).values({ userId, ...values }).returning();
  return row;
}

/** The newest resume that was read successfully, if any. */
export async function findLatestParsedResume(userId: string): Promise<ResumeRow | null> {
  const row = await db.query.resumes.findFirst({
    where: and(eq(resumes.userId, userId), eq(resumes.status, "parsed")),
    orderBy: (r, { desc }) => [desc(r.createdAt)],
  });
  return row ?? null;
}

export async function findResume(userId: string, id: string): Promise<ResumeRow | null> {
  const row = await db.query.resumes.findFirst({ where: and(eq(resumes.id, id), eq(resumes.userId, userId)) });
  return row ?? null;
}

export async function updateResume(userId: string, id: string, set: ResumeUpdate) {
  const [row] = await db
    .update(resumes)
    .set(set)
    .where(and(eq(resumes.id, id), eq(resumes.userId, userId)))
    .returning();
  return row ?? null;
}

/** Move a resume from one status to another. Returns null if it wasn't in the expected status. */
export async function transitionResume(userId: string, id: string, from: ResumeRow["status"], set: ResumeUpdate) {
  const [row] = await db
    .update(resumes)
    .set(set)
    .where(and(eq(resumes.id, id), eq(resumes.userId, userId), eq(resumes.status, from)))
    .returning();
  return row ?? null;
}

/** The user's other resumes that still have a stored file. */
export async function listOlderStoredResumes(userId: string, keepId: string) {
  const rows = await db
    .select({ id: resumes.id, imagekitFileId: resumes.imagekitFileId })
    .from(resumes)
    .where(and(eq(resumes.userId, userId), ne(resumes.id, keepId)));
  return rows.filter((r): r is { id: string; imagekitFileId: string } => r.imagekitFileId !== null);
}

export async function deleteResumeRow(userId: string, id: string) {
  await db.delete(resumes).where(and(eq(resumes.id, id), eq(resumes.userId, userId)));
}

// ---- Cleanup queries (run by the hourly storage cleanup, across all users) ----

/** Users with an upload they started before `before` and never confirmed. */
export async function findUsersWithStaleUploads(before: Date) {
  const rows = await db
    .selectDistinct({ userId: resumes.userId })
    .from(resumes)
    .where(and(eq(resumes.status, "awaiting_upload"), lt(resumes.createdAt, before)));
  return rows.map((r) => r.userId);
}

export async function deleteStaleUploads(userId: string, before: Date) {
  const rows = await db
    .delete(resumes)
    .where(and(eq(resumes.userId, userId), eq(resumes.status, "awaiting_upload"), lt(resumes.createdAt, before)))
    .returning({ id: resumes.id });
  return rows.length;
}

/** File ids of the user's resumes that point at a stored file. */
export async function listStoredFileIds(userId: string) {
  const rows = await db
    .select({ fileId: resumes.imagekitFileId })
    .from(resumes)
    .where(and(eq(resumes.userId, userId), isNotNull(resumes.imagekitFileId)));
  return new Set(rows.map((r) => r.fileId!));
}

/** Resumes stuck in "checking" or "parsing" since before `before` (the background job was lost). */
export async function findStuckParsing(before: Date) {
  return db
    .select({ id: resumes.id, userId: resumes.userId })
    .from(resumes)
    .where(and(inArray(resumes.status, ["checking", "parsing"]), lt(resumes.updatedAt, before)));
}

/** Failed or never-confirmed resumes, last changed before `before`, that still hold a stored file. */
export async function findFailedWithFiles(before: Date) {
  const rows = await db
    .select({ id: resumes.id, userId: resumes.userId, fileId: resumes.imagekitFileId })
    .from(resumes)
    .where(and(inArray(resumes.status, ["failed", "needs_confirmation"]), isNotNull(resumes.imagekitFileId), lt(resumes.updatedAt, before)));
  return rows as { id: string; userId: string; fileId: string }[];
}

/** The user's latest finished uploads, newest first, for the rejection cooldown. */
export async function findRecentResumeOutcomes(userId: string, limit: number) {
  return db
    .select({ status: resumes.status, updatedAt: resumes.updatedAt })
    .from(resumes)
    .where(and(eq(resumes.userId, userId), ne(resumes.status, "awaiting_upload")))
    .orderBy(desc(resumes.createdAt))
    .limit(limit);
}
