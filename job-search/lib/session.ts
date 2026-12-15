import "server-only";
import { headers } from "next/headers";
import { eq } from "drizzle-orm";
import { getAuth } from "./auth";
import { db } from "./db";
import { user } from "./db/schema";

export type SessionUser = { id: string; name: string; email: string; image?: string | null };

export async function getSessionUser(): Promise<SessionUser | null> {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) return null;
  const { id, name, email, image, banned } = session.user as typeof session.user & { banned?: boolean };
  if (banned) return null;
  const row = await db.query.user.findFirst({ where: eq(user.id, id), columns: { banned: true } });
  if (!row || row.banned) return null;
  return { id, name, email, image };
}
