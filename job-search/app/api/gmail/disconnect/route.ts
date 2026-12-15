import { and, eq } from "drizzle-orm";
import { authed } from "@/lib/api";
import { db } from "@/lib/db";
import { account, classificationFeedback, inboxMessages, senderMemory, userProfiles } from "@/lib/db/schema";

export const POST = authed(async ({ user }) => {
  const acc = await db.query.account.findFirst({ where: and(eq(account.userId, user.id), eq(account.providerId, "google")) });
  const token = acc?.refreshToken ?? acc?.accessToken;
  if (token) {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
    }).catch(() => undefined);
  }
  await db.transaction(async (tx) => {
    if (acc) await tx.update(account).set({ accessToken: null, refreshToken: null, idToken: null, scope: "openid email profile" }).where(eq(account.id, acc.id));
    await tx.update(userProfiles).set({ inboxSyncEnabled: false }).where(eq(userProfiles.userId, user.id));
    await tx.delete(inboxMessages).where(eq(inboxMessages.userId, user.id));
    await tx.delete(classificationFeedback).where(eq(classificationFeedback.userId, user.id));
    await tx.delete(senderMemory).where(eq(senderMemory.userId, user.id));
  });
  return { disconnected: true };
});
