import { and, eq, ne } from "drizzle-orm";
import { db } from "@/lib/db";
import { resumes } from "@/lib/db/schema";

// Database access for resumes. Every query is scoped by userId.

export type ResumeRow = typeof resumes.$inferSelect;
type ResumeUpdate = Partial<Omit<typeof resumes.$inferInsert, "id" | "userId">>;

export async function createResume(userId: string, values: { fileName: string; mime: string; sizeBytes: number }) {
  const [row] = await db.insert(resumes).values({ userId, ...values }).returning();
  return row;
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
