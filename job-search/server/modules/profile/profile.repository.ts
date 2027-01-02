import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { user, userProfiles } from "@/lib/db/schema";

export type ProfileRow = typeof userProfiles.$inferSelect;
export type ProfileFields = Pick<
  typeof userProfiles.$inferInsert,
  "headline" | "resumeText" | "targetRoles" | "signature" | "followUpDays" | "phone" | "city" | "currentRole" | "portfolioUrl" | "skills" | "candidateType" | "emailStyle" | "styleLearned"
>;

export async function findProfile(userId: string): Promise<ProfileRow | null> {
  const row = await db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, userId) });
  return row ?? null;
}

export async function renameUser(userId: string, name: string) {
  await db.update(user).set({ name }).where(eq(user.id, userId));
}

export async function upsertProfile(userId: string, set: Partial<ProfileFields>) {
  await db.insert(userProfiles).values({ userId, ...set }).onConflictDoUpdate({ target: userProfiles.userId, set });
}
