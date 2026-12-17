import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";

/**
 * Delete the user row. Every table that belongs to a user references it with
 * ON DELETE CASCADE, so this removes their sessions, board, emails, resumes,
 * memories, credits and the rest in one statement. Shared companies stay.
 */
export async function deleteUserRow(userId: string) {
  const rows = await db.delete(user).where(eq(user.id, userId)).returning({ id: user.id });
  return rows.length > 0;
}

export async function userExists(userId: string) {
  const row = await db.query.user.findFirst({ where: eq(user.id, userId), columns: { id: true } });
  return Boolean(row);
}

/** True if an admin blocked this account. A missing account counts as blocked. */
export async function isBlocked(userId: string) {
  const row = await db.query.user.findFirst({ where: eq(user.id, userId), columns: { banned: true } });
  return !row || row.banned === true;
}
