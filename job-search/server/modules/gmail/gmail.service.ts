import "server-only";
import { setTimeout as sleep } from "node:timers/promises";
import { getAuth, GMAIL_SCOPES } from "@/lib/auth";
import { decrypt, encrypt } from "@/lib/crypto";
import { features } from "@/lib/env";
import { keys } from "@/server/cache/keys";
import { cacheDel, cacheGet, cacheSet, tryLock } from "@/server/cache/redis-safe";
import * as api from "@/server/integrations/gmail-api";
import { GmailNotConnected } from "./gmail-errors";
import { findGmailSettings, findGoogleAccount, forgetGmail, setNeedsReconnect } from "./gmail.repository";
import { createTokenProvider, TokenUnavailable } from "./token-provider";

export { GmailNotConnected };
export type { InboxItem } from "@/server/integrations/gmail-api";

/** Better Auth decrypts the stored token and refreshes it with Google when it's about to expire. */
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

/** What the user has allowed. A connection Google stopped accepting counts as not connected. */
export async function gmailAccess(userId: string) {
  const [acc, settings] = await Promise.all([findGoogleAccount(userId), findGmailSettings(userId)]);
  const scopes = acc?.scope?.split(/[ ,]+/) ?? [];
  const needsReconnect = settings?.gmailNeedsReconnect ?? false;
  return {
    accountId: acc?.id ?? null,
    needsReconnect,
    canSend: !needsReconnect && (scopes.includes(GMAIL_SCOPES.send) || scopes.includes(GMAIL_SCOPES.modify)),
    canRead: !needsReconnect && scopes.includes(GMAIL_SCOPES.modify),
  };
}

/** For the settings page. */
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
  const scopes = acc?.scope?.split(/[ ,]+/) ?? [];
  const allowed = need === "send" ? scopes.includes(GMAIL_SCOPES.send) || scopes.includes(GMAIL_SCOPES.modify) : scopes.includes(GMAIL_SCOPES.modify);
  if (!acc || !allowed) throw new GmailNotConnected(need);
  try {
    return await tokens.getAccessToken(userId);
  } catch (err) {
    if (err instanceof TokenUnavailable) throw new GmailNotConnected("reconnect");
    throw err;
  }
}

/** Run a Gmail call; if Google says the cached token is no longer valid, fetch a fresh one and try once more. */
async function withToken<T>(userId: string, need: "send" | "modify", call: (accessToken: string) => Promise<T>): Promise<T> {
  const token = await tokenFor(userId, need);
  try {
    return await call(token);
  } catch (err) {
    if (!(err instanceof api.GmailApiError) || err.status !== 401) throw err;
    await tokens.forget(userId);
    return call(await tokenFor(userId, need));
  }
}

export async function sendGmail(
  userId: string,
  msg: { to: string; subject: string; body: string; fromName: string; attachment?: api.Attachment; threadId?: string; inReplyTo?: string },
) {
  if (msg.attachment) {
    // Files go through the upload endpoint: the plain one caps the request size.
    const mime = api.buildMime(msg);
    return withToken(userId, "send", (t) => api.sendMimeUpload(t, mime));
  }
  const raw = api.buildRawMessage(msg);
  return withToken(userId, "send", (t) => api.sendMessage(t, raw, msg.threadId));
}

/** The Message-ID of a message the user sent, to reply in its thread. Needs the modify scope; null without it. */
export async function sentMessageId(userId: string, gmailMessageId: string): Promise<string | null> {
  try {
    return await withToken(userId, "modify", (t) => api.getMessageIdHeader(t, gmailMessageId));
  } catch {
    return null;
  }
}

/** Recent inbox messages, plus the token to use for follow-up calls in the same sync. */
export async function listRecentInbox(userId: string, newerThanDays = 2, max = 50) {
  return withToken(userId, "modify", async (accessToken) => ({ accessToken, items: await api.listRecentMessages(accessToken, newerThanDays, max) }));
}

export const getBodyText = api.getBodyText;
export const ensureLabel = api.ensureLabel;
export const archiveWithLabel = (accessToken: string, id: string, labelId: string) => api.modifyLabels(accessToken, id, { add: [labelId], remove: ["INBOX"] });
export const addLabel = (accessToken: string, id: string, labelId: string) => api.modifyLabels(accessToken, id, { add: [labelId] });

/**
 * Disconnect Gmail: revoke access at Google, then forget tokens and sorted-mail data.
 * The stored tokens are encrypted, so we get a decrypted one from Better Auth to revoke.
 */
export async function disconnectGmail(userId: string) {
  const acc = await findGoogleAccount(userId);
  if (acc) {
    const token = await fetchFromBetterAuth(userId).catch(() => null);
    if (token) await api.revokeToken(token.accessToken).catch(() => false);
  }
  await tokens.forget(userId);
  await forgetGmail(userId, acc?.id ?? null);
  return { disconnected: true };
}

/** Called when Better Auth saves new Google tokens (sign-in, reconnect, refresh). */
export async function onGoogleTokensSaved(userId: string) {
  await tokens.forget(userId);
  await setNeedsReconnect(userId, false);
}

/** One message's HTML, for the job-alert parser. Needs the modify scope. */
export async function readMessageHtml(userId: string, gmailMessageId: string) {
  return withToken(userId, "modify", (t) => api.getBodyHtml(t, gmailMessageId));
}
