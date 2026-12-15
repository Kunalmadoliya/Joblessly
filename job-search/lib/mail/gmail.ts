import { and, eq } from "drizzle-orm";
import { getAuth, GMAIL_SCOPES } from "../auth";
import { db } from "../db";
import { account } from "../db/schema";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export class GmailNotConnected extends Error {
  constructor(public missing: "send" | "modify") {
    super(missing === "send" ? "Connect Gmail to send emails." : "Allow inbox access to sort replies.");
  }
}

export async function gmailAccess(userId: string) {
  const acc = await db.query.account.findFirst({
    where: and(eq(account.userId, userId), eq(account.providerId, "google")),
  });
  const scopes = acc?.scope?.split(/[ ,]+/) ?? [];
  return {
    accountId: acc?.id ?? null,
    canSend: scopes.includes(GMAIL_SCOPES.send) || scopes.includes(GMAIL_SCOPES.modify),
    canRead: scopes.includes(GMAIL_SCOPES.modify),
  };
}

async function token(userId: string, need: "send" | "modify"): Promise<string> {
  const access = await gmailAccess(userId);
  if (!access.accountId || (need === "send" ? !access.canSend : !access.canRead)) throw new GmailNotConnected(need);

  const res = await getAuth().api.getAccessToken({ body: { accountId: access.accountId, userId } });
  if (!res?.accessToken) throw new GmailNotConnected(need);
  return res.accessToken;
}

async function gmail<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json", ...init?.headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`Gmail ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return (await res.json()) as T;
}

const noNewlines = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
const encodeHeader = (s: string) =>
  /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`;

export async function sendGmail(userId: string, msg: { to: string; subject: string; body: string; fromName: string }) {
  const accessToken = await token(userId, "send");
  const to = noNewlines(msg.to);
  if (!/^[^@\s<>]+@[^@\s<>]+$/.test(to)) throw new Error("Invalid recipient address.");
  const mime = [
    `To: ${to}`,
    `Subject: ${encodeHeader(noNewlines(msg.subject))}`,
    `From: ${encodeHeader(noNewlines(msg.fromName))} <me>`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(msg.body, "utf8").toString("base64"),
  ].join("\r\n");
  const raw = Buffer.from(mime).toString("base64url");
  return gmail<{ id: string; threadId: string }>(accessToken, "/messages/send", {
    method: "POST",
    body: JSON.stringify({ raw }),
  });
}

type Header = { name: string; value: string };
type GmailMessage = {
  id: string;
  threadId: string;
  labelIds?: string[];
  snippet: string;
  internalDate: string;
  payload?: { headers?: Header[]; mimeType?: string; body?: { data?: string }; parts?: GmailMessage["payload"][] };
};

export type InboxItem = {
  id: string;
  threadId: string;
  labelIds: string[];
  from: string;
  fromAddress: string;
  fromDomain: string;
  subject: string;
  snippet: string;
  receivedAt: Date;
  headers: Record<string, string>;
};

export async function listRecentInbox(userId: string, newerThanDays = 2, max = 50): Promise<{ accessToken: string; items: InboxItem[] }> {
  const accessToken = await token(userId, "modify");
  const q = encodeURIComponent(`newer_than:${newerThanDays}d -in:sent -in:chats -in:drafts`);
  const list = await gmail<{ messages?: { id: string }[] }>(accessToken, `/messages?q=${q}&maxResults=${max}&includeSpamTrash=true`);
  const wanted = ["From", "Subject", "List-Unsubscribe", "Precedence", "Auto-Submitted", "List-Id"];
  const items: InboxItem[] = [];
  for (const { id } of list.messages ?? []) {
    const m = await gmail<GmailMessage>(
      accessToken,
      `/messages/${id}?format=metadata&${wanted.map((h) => `metadataHeaders=${h}`).join("&")}`,
    );
    const headers = Object.fromEntries((m.payload?.headers ?? []).map((h) => [h.name.toLowerCase(), h.value]));
    const from = headers["from"] ?? "";
    const fromAddress = (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();
    items.push({
      id: m.id,
      threadId: m.threadId,
      labelIds: m.labelIds ?? [],
      from,
      fromAddress,
      fromDomain: fromAddress.split("@")[1] ?? "",
      subject: headers["subject"] ?? "(no subject)",
      snippet: m.snippet ?? "",
      receivedAt: new Date(Number(m.internalDate)),
      headers,
    });
  }
  return { accessToken, items };
}

function decodePart(p: GmailMessage["payload"]): string {
  if (!p) return "";
  if (p.mimeType === "text/plain" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8");
  for (const part of p.parts ?? []) {
    const t = decodePart(part);
    if (t) return t;
  }
  if (p.mimeType === "text/html" && p.body?.data)
    return Buffer.from(p.body.data, "base64url").toString("utf8").replace(/<[^>]+>/g, " ");
  return "";
}

export async function getBodyText(accessToken: string, id: string): Promise<string> {
  const m = await gmail<GmailMessage>(accessToken, `/messages/${id}?format=full`);
  return decodePart(m.payload).replace(/\s+/g, " ").slice(0, 3000);
}

export async function ensureLabel(accessToken: string, name: string): Promise<string> {
  const { labels } = await gmail<{ labels: { id: string; name: string }[] }>(accessToken, "/labels");
  const found = labels.find((l) => l.name === name);
  if (found) return found.id;
  const created = await gmail<{ id: string }>(accessToken, "/labels", {
    method: "POST",
    body: JSON.stringify({ name, labelListVisibility: "labelShow", messageListVisibility: "show" }),
  });
  return created.id;
}

export async function archiveWithLabel(accessToken: string, id: string, labelId: string) {
  await gmail(accessToken, `/messages/${id}/modify`, {
    method: "POST",
    body: JSON.stringify({ addLabelIds: [labelId], removeLabelIds: ["INBOX"] }),
  });
}
