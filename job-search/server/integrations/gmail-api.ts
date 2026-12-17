import "server-only";

// Thin Gmail REST wrapper: every call takes an access token. No token handling here.

const API = "https://gmail.googleapis.com/gmail/v1/users/me";

export class GmailApiError extends Error {
  constructor(
    public status: number,
    detail: string,
  ) {
    super(`Gmail ${status}: ${detail.slice(0, 300)}`);
  }
}

async function gmail<T>(accessToken: string, path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json", ...init?.headers },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new GmailApiError(res.status, await res.text());
  return (await res.json()) as T;
}

const noNewlines = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
const encodeHeader = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);

/** Build the raw RFC 822 message. Header values have newlines stripped, so no header injection. */
export function buildRawMessage(msg: { to: string; subject: string; body: string; fromName: string }): string {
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
  return Buffer.from(mime).toString("base64url");
}

export function sendMessage(accessToken: string, raw: string) {
  return gmail<{ id: string; threadId: string }>(accessToken, "/messages/send", { method: "POST", body: JSON.stringify({ raw }) });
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

export async function listRecentMessages(accessToken: string, newerThanDays: number, max: number): Promise<InboxItem[]> {
  const q = encodeURIComponent(`newer_than:${newerThanDays}d -in:sent -in:chats -in:drafts`);
  const list = await gmail<{ messages?: { id: string }[] }>(accessToken, `/messages?q=${q}&maxResults=${max}&includeSpamTrash=true`);
  const wanted = ["From", "Subject", "List-Unsubscribe", "Precedence", "Auto-Submitted", "List-Id"];
  const items: InboxItem[] = [];
  for (const { id } of list.messages ?? []) {
    const m = await gmail<GmailMessage>(accessToken, `/messages/${id}?format=metadata&${wanted.map((h) => `metadataHeaders=${h}`).join("&")}`);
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
  return items;
}

function decodePart(p: GmailMessage["payload"]): string {
  if (!p) return "";
  if (p.mimeType === "text/plain" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8");
  for (const part of p.parts ?? []) {
    const t = decodePart(part);
    if (t) return t;
  }
  if (p.mimeType === "text/html" && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8").replace(/<[^>]+>/g, " ");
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

export async function modifyLabels(accessToken: string, id: string, change: { add?: string[]; remove?: string[] }) {
  await gmail(accessToken, `/messages/${id}/modify`, {
    method: "POST",
    body: JSON.stringify({ addLabelIds: change.add ?? [], removeLabelIds: change.remove ?? [] }),
  });
}

/** Revoke a token at Google. Revoking an access token also revokes its refresh token. */
export async function revokeToken(token: string) {
  const res = await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}
