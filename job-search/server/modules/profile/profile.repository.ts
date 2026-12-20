import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";

// Database access for the user's profile.

export type ProfileRow = typeof userProfiles.$inferSelect;
export type ProfileFields = Pick<
  typeof userProfiles.$inferInsert,
  "headline" | "resumeText" | "targetRoles" | "signature" | "followUpDays" | "phone" | "city" | "currentRole" | "portfolioUrl" | "skills" | "candidateType"
>;

export async function findProfile(userId: string): Promise<ProfileRow | null> {
  const row = await db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, userId) });
  return row ?? null;
}

export async function upsertProfile(userId: string, set: Partial<ProfileFields>) {
  await db.insert(userProfiles).values({ userId, ...set }).onConflictDoUpdate({ target: userProfiles.userId, set });
}
