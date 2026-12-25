import "server-only";
import * as cheerio from "cheerio";
import { mapPool } from "@/lib/pool";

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

export type Attachment = { fileName: string; mime: string; bytes: Uint8Array };

const base64Lines = (b: Uint8Array | string) => (Buffer.from(b as Uint8Array).toString("base64").match(/.{1,76}/g) ?? []).join("\r\n");

function fileNames(name: string) {
  const clean = noNewlines(name).replace(/["\\]/g, "");
  return { ascii: clean.replace(/[^\x20-\x7e]/g, "_") || "resume", exact: encodeURIComponent(clean) };
}

export function buildMime(msg: { to: string; subject: string; body: string; fromName: string; attachment?: Attachment; inReplyTo?: string }): string {
  const to = noNewlines(msg.to);
  if (!/^[^@\s<>]+@[^@\s<>]+$/.test(to)) throw new Error("Invalid recipient address.");
  const head = [`To: ${to}`, `Subject: ${encodeHeader(noNewlines(msg.subject))}`, `From: ${encodeHeader(noNewlines(msg.fromName))} <me>`, "MIME-Version: 1.0"];
  const ref = msg.inReplyTo ? noNewlines(msg.inReplyTo) : "";
  if (/^<[^<>\s]+>$/.test(ref)) head.push(`In-Reply-To: ${ref}`, `References: ${ref}`);
  const text = ['Content-Type: text/plain; charset="UTF-8"', "Content-Transfer-Encoding: base64", "", base64Lines(Buffer.from(msg.body, "utf8"))];
  if (!msg.attachment) return [...head, ...text].join("\r\n");

  const a = msg.attachment;
  const boundary = `jl-${crypto.randomUUID()}`;
  const mime = /^[\w.+-]+\/[\w.+-]+$/.test(a.mime) ? a.mime : "application/octet-stream";
  const name = fileNames(a.fileName);
  return [
    ...head,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    ...text,
    `--${boundary}`,
    `Content-Type: ${mime}; name="${name.ascii}"`,
    `Content-Disposition: attachment; filename="${name.ascii}"; filename*=UTF-8''${name.exact}`,
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(a.bytes),
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

export const buildRawMessage = (msg: Parameters<typeof buildMime>[0]) => Buffer.from(buildMime(msg)).toString("base64url");

export function sendMessage(accessToken: string, raw: string, threadId?: string) {
  return gmail<{ id: string; threadId: string }>(accessToken, "/messages/send", { method: "POST", body: JSON.stringify(threadId ? { raw, threadId } : { raw }) });
}

export async function getMessageIdHeader(accessToken: string, id: string): Promise<string | null> {
  const m = await gmail<GmailMessage>(accessToken, `/messages/${id}?format=metadata&metadataHeaders=Message-ID`);
  return m.payload?.headers?.find((h) => h.name.toLowerCase() === "message-id")?.value ?? null;
}

export async function sendMimeUpload(accessToken: string, mime: string) {
  const res = await fetch("https://gmail.googleapis.com/upload/gmail/v1/users/me/messages/send?uploadType=media", {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "message/rfc822" },
    body: mime,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new GmailApiError(res.status, await res.text());
  return (await res.json()) as { id: string; threadId: string };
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

const SUMMARY_HEADERS = ["From", "Subject", "List-Unsubscribe", "Precedence", "Auto-Submitted", "List-Id"];

async function fetchSummary(accessToken: string, id: string): Promise<InboxItem> {
  const m = await gmail<GmailMessage>(accessToken, `/messages/${id}?format=metadata&${SUMMARY_HEADERS.map((h) => `metadataHeaders=${h}`).join("&")}`);
  const headers = Object.fromEntries((m.payload?.headers ?? []).map((h) => [h.name.toLowerCase(), h.value]));
  const from = headers["from"] ?? "";
  const fromAddress = (from.match(/<([^>]+)>/)?.[1] ?? from).trim().toLowerCase();
  return {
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
  };
}

export async function listRecentMessages(accessToken: string, newerThanDays: number, max: number): Promise<InboxItem[]> {
  const q = encodeURIComponent(`newer_than:${newerThanDays}d -in:sent -in:chats -in:drafts`);
  const list = await gmail<{ messages?: { id: string }[] }>(accessToken, `/messages?q=${q}&maxResults=${max}&includeSpamTrash=true`);
  return mapPool(list.messages ?? [], 10, ({ id }) => fetchSummary(accessToken, id));
}

export async function listMailbox(accessToken: string, opts: { pageToken?: string; q?: string; max: number }): Promise<{ items: InboxItem[]; nextPageToken: string | null }> {
  const params = new URLSearchParams({ labelIds: "INBOX", maxResults: String(opts.max) });
  if (opts.pageToken) params.set("pageToken", opts.pageToken);
  if (opts.q) params.set("q", opts.q);
  const list = await gmail<{ messages?: { id: string }[]; nextPageToken?: string }>(accessToken, `/messages?${params}`);
  const items = await mapPool(list.messages ?? [], 10, ({ id }) => fetchSummary(accessToken, id));
  return { items, nextPageToken: list.nextPageToken ?? null };
}

export type FullMail = {
  id: string;
  threadId: string;
  from: string;
  replyTo: string;
  to: string;
  cc: string;
  subject: string;
  messageIdHeader: string | null;
  receivedAt: Date;
  unread: boolean;
  text: string;
};

function htmlToText(html: string) {
  const $ = cheerio.load(html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d|table)>/gi, "\n"));
  $("script, style, head").remove();
  $("a[href]").each((_, a) => {
    const href = $(a).attr("href") ?? "";
    const label = $(a).text().trim();
    if (/^https?:/i.test(href) && label && label !== href) $(a).append(` (${href})`);
  });
  return $.root().text();
}

export async function getMessageFull(accessToken: string, id: string): Promise<FullMail> {
  const m = await gmail<GmailMessage>(accessToken, `/messages/${id}?format=full`);
  const headers = Object.fromEntries((m.payload?.headers ?? []).map((h) => [h.name.toLowerCase(), h.value]));
  const plain = findPart(m.payload, "text/plain");
  const raw = plain || htmlToText(findPart(m.payload, "text/html"));
  return {
    id: m.id,
    threadId: m.threadId,
    from: headers["from"] ?? "",
    replyTo: headers["reply-to"] ?? "",
    to: headers["to"] ?? "",
    cc: headers["cc"] ?? "",
    subject: headers["subject"] ?? "(no subject)",
    messageIdHeader: headers["message-id"]?.trim() ?? null,
    receivedAt: new Date(Number(m.internalDate)),
    unread: (m.labelIds ?? []).includes("UNREAD"),
    text: raw.replace(/\r\n/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 60_000),
  };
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

function findPart(p: GmailMessage["payload"], mime: string): string {
  if (!p) return "";
  if (p.mimeType === mime && p.body?.data) return Buffer.from(p.body.data, "base64url").toString("utf8");
  for (const part of p.parts ?? []) {
    const t = findPart(part, mime);
    if (t) return t;
  }
  return "";
}

export async function getBodyHtml(accessToken: string, id: string): Promise<string> {
  const m = await gmail<GmailMessage>(accessToken, `/messages/${id}?format=full`);
  const html = findPart(m.payload, "text/html");
  if (html) return html.slice(0, 400_000);
  const text = findPart(m.payload, "text/plain").slice(0, 100_000);
  return `<pre>${text.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</pre>`;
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

export async function revokeToken(token: string) {
  const res = await fetch("https://oauth2.googleapis.com/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok;
}
