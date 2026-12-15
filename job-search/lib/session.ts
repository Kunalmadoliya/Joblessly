import "server-only";
import { headers } from "next/headers";
import { getAuth } from "./auth";

export type SessionUser = { id: string; name: string; email: string; image?: string | null };

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, name, email, image } = session.user;
  return { id, name, email, image };
}
