import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { getAuth } from "@/lib/auth";
import { decrypt, encrypt } from "@/lib/crypto";
import { features } from "@/lib/env";
import { allowsRead, allowsSend } from "@/lib/gmail-scopes";
import { keys } from "@/server/cache/keys";
import { cacheDel, cacheGet, cacheSet, tryLock } from "@/server/cache/redis-safe";
import * as api from "@/server/integrations/gmail-api";
import { GmailNotConnected, isMissingPermission } from "./gmail-errors";
import { findGmailSettings, findGoogleAccount, forgetGmail, setNeedsReconnect } from "./gmail.repository";
import { createTokenProvider, TokenUnavailable } from "./token-provider";

export { GmailNotConnected };
export type { InboxItem } from "@/server/integrations/gmail-api";

async function fetchFromBetterAuth(userId: string) {
  const acc = await findGoogleAccount(userId);
  if (!acc) throw new Error("No Google account.");
  const res = await getAuth().api.getAccessToken({ body: { accountId: acc.id, userId } });
  if (!res?.accessToken) throw new Error("Better Auth returned no access token.");
  return { accessToken: res.accessToken, expiresAt: res.accessTokenExpiresAt ? new Date(res.accessTokenExpiresAt) : null };
}

const tokens = createTokenProvider({
  cacheGet,
  cacheSet,
  cacheDel,
  tryLock,
  encrypt,
  decrypt,
  fetchToken: fetchFromBetterAuth,
  setNeedsReconnect,
  keys: { token: keys.gmailAccessToken, lock: keys.gmailRefreshLock },
  sleep: (ms) => sleep(ms),
  now: () => Date.now(),
});

export async function gmailAccess(userId: string) {
  const [acc, settings] = await Promise.all([findGoogleAccount(userId), findGmailSettings(userId)]);
  const needsReconnect = settings?.gmailNeedsReconnect ?? false;
  return {
    accountId: acc?.id ?? null,
    needsReconnect,
    canSend: !needsReconnect && allowsSend(acc?.scope),
    canRead: !needsReconnect && allowsRead(acc?.scope),
  };
}

export async function gmailStatus(userId: string) {
  const [access, settings] = await Promise.all([gmailAccess(userId), findGmailSettings(userId)]);
  return {
    googleConfigured: features.google(),
    canSend: access.canSend,
    canRead: access.canRead,
    inboxSyncEnabled: settings?.inboxSyncEnabled ?? false,
    lastSyncedAt: settings?.inboxLastSyncedAt?.toISOString() ?? null,
  };
}

async function tokenFor(userId: string, need: "send" | "modify"): Promise<string> {
  const acc = await findGoogleAccount(userId);
  const allowed = need === "send" ? allowsSend(acc?.scope) : allowsRead(acc?.scope);
  if (!acc || !allowed) throw new GmailNotConnected(need);
  try {
    return await tokens.getAccessToken(userId);
  } catch (err) {
    if (err instanceof TokenUnavailable) throw new GmailNotConnected("reconnect");
    throw err;
  }
}

async function withToken<T>(userId: string, need: "send" | "modify", call: (accessToken: string) => Promise<T>): Promise<T> {
  const token = await tokenFor(userId, need);
  try {
    return await call(token);
  } catch (err) {
    if (!(err instanceof api.GmailApiError)) throw err;
    // Google's screen lets people untick the Gmail box, and our saved list of permissions can't tell.
    if (isMissingPermission(err.status, err.message)) {
      await tokens.forget(userId);
      await setNeedsReconnect(userId, true);
      throw new GmailNotConnected(need);
    }
    if (err.status !== 401) throw err;
    await tokens.forget(userId);
    return call(await tokenFor(userId, need));
  }
}

export async function sendGmail(
  userId: string,
  msg: { to: string; subject: string; body: string; fromName: string; attachment?: api.Attachment; threadId?: string; inReplyTo?: string },
) {
  if (msg.attachment) {
    const mime = api.buildMime(msg);
    return withToken(userId, "send", (t) => api.sendMimeUpload(t, mime));
  }
  const raw = api.buildRawMessage(msg);
  return withToken(userId, "send", (t) => api.sendMessage(t, raw, msg.threadId));
}

export async function sentMessageId(userId: string, gmailMessageId: string): Promise<string | null> {
  try {
    return await withToken(userId, "modify", (t) => api.getMessageIdHeader(t, gmailMessageId));
  } catch {
    return null;
  }
}

export async function listRecentInbox(userId: string, newerThanDays = 2, max = 50, from?: string) {
  return withToken(userId, "modify", async (accessToken) => ({ accessToken, items: await api.listRecentMessages(accessToken, newerThanDays, max, from) }));
}

export async function listMailbox(userId: string, opts: { pageToken?: string; q?: string }) {
  return withToken(userId, "modify", (t) => api.listMailbox(t, { ...opts, max: 15 }));
}

export async function readMail(userId: string, id: string) {
  return withToken(userId, "modify", (t) => api.getMessageFull(t, id));
}

export const getBodyText = api.getBodyText;
export const ensureLabel = api.ensureLabel;
export const archiveWithLabel = (accessToken: string, id: string, labelId: string) => api.modifyLabels(accessToken, id, { add: [labelId], remove: ["INBOX"] });
export const addLabel = (accessToken: string, id: string, labelId: string) => api.modifyLabels(accessToken, id, { add: [labelId] });

export async function disconnectGmail(userId: string, { deleteEmails = false } = {}) {
  const acc = await findGoogleAccount(userId);
  if (acc) {
    const token = await fetchFromBetterAuth(userId).catch(() => null);
    if (token) await api.revokeToken(token.accessToken).catch(() => false);
  }
  await tokens.forget(userId);
  await forgetGmail(userId, acc?.id ?? null, deleteEmails);
  return { disconnected: true };
}

export async function onGoogleTokensSaved(userId: string) {
  await tokens.forget(userId);
  await setNeedsReconnect(userId, false);
}

export async function readMessageHtml(userId: string, gmailMessageId: string) {
  return withToken(userId, "modify", (t) => api.getBodyHtml(t, gmailMessageId));
}
