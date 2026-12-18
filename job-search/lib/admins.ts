import "server-only";
import { eq } from "drizzle-orm";
import { db } from "./db";
import { user } from "./db/schema";
import { env } from "./env";

/** Emails in ADMIN_EMAILS (comma separated) are admins. */
export function isAdminEmail(email: string) {
  return env()
    .ADMIN_EMAILS.split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

/** Whether this user is an admin, looked up by id. */
export async function isAdminUser(userId: string) {
  if (!env().ADMIN_EMAILS.trim()) return false;
  const row = await db.query.user.findFirst({ where: eq(user.id, userId), columns: { email: true } });
  return row ? isAdminEmail(row.email) : false;
}
