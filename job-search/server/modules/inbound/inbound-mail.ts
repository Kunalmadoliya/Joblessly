import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import * as cheerio from "cheerio";
import { z } from "zod";
import type { JobPortal } from "@/lib/db/schema";
import { PORTAL_SENDERS, portalForSender } from "@/server/modules/autopilot/job-alert-parsers";

const text = z
  .string()
  .nullish()
  .transform((v) => v ?? "");
const list = <T extends z.ZodType>(item: T) =>
  z
    .array(item)
    .nullish()
    .transform((v) => v ?? []);
const address = z.object({ Email: text });

export const inboundMail = z.object({
  From: text,
  FromFull: z.object({ Email: text }).nullish(),
  ToFull: list(address),
  CcFull: list(address),
  BccFull: list(address),
  OriginalRecipient: text,
  Subject: text,
  MessageID: text,
  HtmlBody: text,
  TextBody: text,
  Headers: list(z.object({ Name: text, Value: text })),
});

export type InboundMail = z.infer<typeof inboundMail>;

const TOKEN = /^[a-z2-7]{16}$/;
const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/i;
const GOOGLE_FORWARDING = "forwarding-noreply@google.com";
const GOOGLE_LINK_HOSTS = new Set(["mail-settings.google.com", "mail.google.com"]);

export function newToken() {
  const bytes = randomBytes(10);
  let bits = 0;
  let value = 0;
  let out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

const splitAddress = (configured: string) => {
  const c = configured.trim().toLowerCase();
  const at = c.lastIndexOf("@");
  return at === -1 ? { local: null, domain: c } : { local: c.slice(0, at), domain: c.slice(at + 1) };
};

export function inboundAddress(token: string, configured: string) {
  const { local, domain } = splitAddress(configured);
  return local ? `${local}+${token}@${domain}` : `${token}@${domain}`;
}

export function emailOf(value: string) {
  return value.match(EMAIL)?.[0].toLowerCase() ?? "";
}

export function domainOf(value: string) {
  const e = emailOf(value);
  return e ? e.slice(e.lastIndexOf("@") + 1) : "";
}

const header = (mail: InboundMail, name: string) =>
  mail.Headers.filter((h) => h.Name.toLowerCase() === name.toLowerCase()).map((h) => h.Value);

export function recipientsOf(mail: InboundMail) {
  const raw = [
    mail.OriginalRecipient,
    ...mail.ToFull.map((a) => a.Email),
    ...mail.CcFull.map((a) => a.Email),
    ...mail.BccFull.map((a) => a.Email),
    ...header(mail, "X-Forwarded-To"),
    ...header(mail, "X-Original-To"),
    ...header(mail, "Delivered-To"),
  ];
  return [...new Set(raw.flatMap((r) => r.split(",")).map(emailOf).filter(Boolean))];
}

export function tokenFor(mail: InboundMail, configured: string): string | null {
  const { local: base, domain } = splitAddress(configured);
  for (const r of recipientsOf(mail)) {
    const at = r.lastIndexOf("@");
    if (r.slice(at + 1) !== domain) continue;
    const local = r.slice(0, at);
    const token = base ? (local.startsWith(`${base}+`) ? local.slice(base.length + 1) : "") : local.split("+")[0];
    if (TOKEN.test(token)) return token;
  }
  return null;
}

export function senderOf(mail: InboundMail) {
  return emailOf(mail.FromFull?.Email || mail.From);
}

export function plainText(mail: InboundMail) {
  if (mail.TextBody.trim()) return mail.TextBody;
  const $ = cheerio.load(mail.HtmlBody.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d)>/gi, "\n"));
  $("script, style, head").remove();
  return $.root().text();
}

export function forwardedSenders(body: string) {
  const out: string[] = [];
  for (const m of body.matchAll(/^[\s>*]*(?:from|de|von)\s*:\s*\**\s*(.+)$/gim)) {
    const d = domainOf(m[1]);
    if (d) out.push(d);
    if (out.length >= 3) break;
  }
  return out;
}

export function portalOf(mail: InboundMail, picked: readonly JobPortal[]): JobPortal | null {
  const domains = [domainOf(senderOf(mail)), ...forwardedSenders(plainText(mail))].filter(Boolean);
  for (const d of domains) {
    const p = portalForSender(d, picked);
    if (p) return p;
  }
  return null;
}

export function gmailConfirmation(mail: InboundMail): { code: string; link: string | null } | null {
  if (senderOf(mail) !== GOOGLE_FORWARDING) return null;
  const body = plainText(mail);
  const code = mail.Subject.match(/\(#(\d{6,12})\)/)?.[1] ?? body.match(/confirmation code:\s*(\d{6,12})/i)?.[1];
  if (!code) return null;
  const link =
    [...`${body}\n${mail.HtmlBody}`.matchAll(/https:\/\/[^\s"'<>]+/g)]
      .map((m) => m[0].replace(/&amp;/g, "&"))
      .find((u) => {
        try {
          return GOOGLE_LINK_HOSTS.has(new URL(u).hostname);
        } catch {
          return false;
        }
      }) ?? null;
  return { code, link: link?.slice(0, 1000) ?? null };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function bodyHtml(mail: InboundMail) {
  if (mail.HtmlBody.trim()) return mail.HtmlBody;
  return mail.TextBody.split(/\r?\n/)
    .map((line) => `<div>${escapeHtml(line).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}">${u}</a>`)}</div>`)
    .join("\n");
}

export function messageKey(mail: InboundMail) {
  const id = header(mail, "Message-ID")[0]?.trim() || mail.MessageID.trim();
  return (id || createHash("sha256").update(`${senderOf(mail)}\n${mail.Subject}\n${mail.HtmlBody || mail.TextBody}`).digest("hex")).toLowerCase().slice(0, 300);
}

const digest = (s: string) => createHash("sha256").update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));

export function secretMatches(authorization: string | null, key: string | null, secret: string) {
  if (!secret) return false;
  if (key && same(key, secret)) return true;
  const basic = authorization?.match(/^Basic\s+(.+)$/i)?.[1];
  if (!basic) return false;
  const decoded = Buffer.from(basic, "base64").toString("utf8");
  const password = decoded.slice(decoded.indexOf(":") + 1);
  return same(password, secret);
}

export function gmailFilter(portals: readonly JobPortal[]) {
  const picked = portals.length ? portals : (Object.keys(PORTAL_SENDERS) as JobPortal[]);
  return `from:(${picked.flatMap((p) => PORTAL_SENDERS[p]).join(" OR ")})`;
}
