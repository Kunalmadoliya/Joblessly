import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";

export async function deleteUserRow(userId: string) {
  const rows = await db.delete(user).where(eq(user.id, userId)).returning({ id: user.id });
  return rows.length > 0;
}

export async function userExists(userId: string) {
  const row = await db.query.user.findFirst({ where: eq(user.id, userId), columns: { id: true } });
  return Boolean(row);
}

export async function isBlocked(userId: string) {
  const row = await db.query.user.findFirst({ where: eq(user.id, userId), columns: { banned: true } });
  return !row || row.banned === true;
}
