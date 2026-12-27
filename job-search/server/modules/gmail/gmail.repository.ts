import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { account, autopilotSettings, classificationFeedback, emails, followUps, inboxMessages, replyEvents, senderMemory, userProfiles } from "@/lib/db/schema";

export async function findGoogleAccount(userId: string) {
  const row = await db.query.account.findFirst({
    where: and(eq(account.userId, userId), eq(account.providerId, "google")),
    columns: { id: true, scope: true },
  });
  return row ?? null;
}

export async function findGmailSettings(userId: string) {
  const row = await db.query.userProfiles.findFirst({
    where: eq(userProfiles.userId, userId),
    columns: { gmailNeedsReconnect: true, inboxSyncEnabled: true, inboxLastSyncedAt: true },
  });
  return row ?? null;
}

export async function setNeedsReconnect(userId: string, value: boolean) {
  if (value) {
    await db
      .insert(userProfiles)
      .values({ userId, gmailNeedsReconnect: true })
      .onConflictDoUpdate({ target: userProfiles.userId, set: { gmailNeedsReconnect: true } });
  } else {
    await db.update(userProfiles).set({ gmailNeedsReconnect: false }).where(and(eq(userProfiles.userId, userId), eq(userProfiles.gmailNeedsReconnect, true)));
  }
}

export async function forgetGmail(userId: string, accountId: string | null, deleteEmails = false) {
  await db.transaction(async (tx) => {
    if (accountId) {
      await tx
        .update(account)
        .set({ accessToken: null, refreshToken: null, idToken: null, scope: "openid email profile" })
        .where(and(eq(account.id, accountId), eq(account.userId, userId)));
    }
    await tx.update(userProfiles).set({ inboxSyncEnabled: false, gmailNeedsReconnect: false }).where(eq(userProfiles.userId, userId));
    await tx.delete(inboxMessages).where(eq(inboxMessages.userId, userId));
    await tx.delete(classificationFeedback).where(eq(classificationFeedback.userId, userId));
    await tx.delete(senderMemory).where(eq(senderMemory.userId, userId));
    await tx.delete(replyEvents).where(eq(replyEvents.userId, userId));
    if (deleteEmails) await tx.delete(emails).where(eq(emails.userId, userId));
    await tx.update(autopilotSettings).set({ enabled: false }).where(eq(autopilotSettings.userId, userId));
    await tx
      .update(followUps)
      .set({ status: "skipped", skipReason: "Gmail was disconnected." })
      .where(and(eq(followUps.userId, userId), eq(followUps.status, "scheduled")));
  });
}
