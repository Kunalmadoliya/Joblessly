import { eq } from "drizzle-orm";
import { authed, parseJson } from "@/lib/api";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { profileInput } from "@/lib/validators";

export const GET = authed(async ({ user }) => {
  const p = await db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, user.id) });
  return {
    headline: p?.headline ?? "",
    resumeText: p?.resumeText ?? "",
    targetRoles: p?.targetRoles ?? "",
    signature: p?.signature ?? "",
    followUpDays: p?.followUpDays ?? 5,
  };
});

export const PUT = authed(async ({ user, req }) => {
  const input = await parseJson(req, profileInput);
  await db.insert(userProfiles).values({ userId: user.id, ...input }).onConflictDoUpdate({ target: userProfiles.userId, set: input });
  return { ok: true };
});
