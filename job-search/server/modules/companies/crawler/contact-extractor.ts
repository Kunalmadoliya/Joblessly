import * as cheerio from "cheerio";
import { findPhoneNumbersInText, parsePhoneNumberFromString } from "libphonenumber-js";

export type FoundContact = {
  kind: "phone" | "email";
  value: string;
  label: string | null;
  sourceUrl: string;
  confidence: number;
};

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}/gi;
const JUNK_EMAIL = /\.(png|jpe?g|gif|svg|webp|css|js)$|@(example|domain|email|sentry|wixpress|sentry-next)\.|^(abuse|no-?reply|do-?not-?reply|privacy|legal|dmca|security|postmaster|webmaster|unsubscribe)@/i;
export const isJunkEmail = (v: string) => JUNK_EMAIL.test(v);
const HIRING_LOCALS = /^(hr|careers?|jobs?|recruit(ment|ing|er)?|talent|hiring|people)$/i;
const PHONE_CONTEXT = /phone|\bph\b|\btel\b|telephone|mobile|\bmob\b|\bcall|contact|whats\s?app|helpline|landline|office|\bhr\b|career|recruit|hiring|reach|enquir|support|☎|📞|✆/i;
const GENERAL_LOCALS =/^(info|contact|hello|enquir(y|ies)|support|admin|office)$/i;

export function labelForEmail(local: string): { label: string | null; boost: number } {
  if (HIRING_LOCALS.test(local)) return { label: "Hiring", boost: 30 };
  if (GENERAL_LOCALS.test(local)) return { label: "General", boost: 10 };
  return { label: null, boost: 0 };
}

function collectContacts(input: { text: string; mailtos: string[]; tels: string[]; pageUrl: string; companyDomain: string }) {
  const { text, pageUrl, companyDomain } = input;
  const found = new Map<string, FoundContact>();
  const isCareerPage = /career|job|hiring|join|work-with/i.test(pageUrl);

  const addEmail = (raw: string) => {
    let value = raw.trim().toLowerCase();
    try {
      value = decodeURIComponent(value);
    } catch {}
    value = value.replace(/^(mailto:)+/, "").split("?")[0].trim();
    if (!/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/.test(value) || JUNK_EMAIL.test(value)) return;
    const [local, domain] = value.split("@");
    const sameDomain = domain === companyDomain || domain.endsWith(`.${companyDomain}`);
    const { label, boost } = labelForEmail(local);
    const confidence = Math.min(100, (sameDomain ? 55 : 25) + boost + (isCareerPage ? 10 : 0));
    const key = `email:${value}`;
    const prev = found.get(key);
    if (!prev || prev.confidence < confidence) found.set(key, { kind: "email", value, label, sourceUrl: pageUrl, confidence });
  };

  const addPhone = (e164: string, labelHint: string | null, base: number) => {
    const key = `phone:${e164}`;
    const prev = found.get(key);
    const confidence = Math.min(100, base + (isCareerPage ? 10 : 0));
    if (!prev || prev.confidence < confidence)
      found.set(key, { kind: "phone", value: e164, label: labelHint, sourceUrl: pageUrl, confidence });
  };

  for (const m of input.mailtos) addEmail(m);
  for (const t of input.tels) {
    const p = parsePhoneNumberFromString(t, "IN");
    if (p?.isValid()) addPhone(p.number, null, 70);
  }
  for (const m of text.match(EMAIL_RE) ?? []) addEmail(m);
  for (const m of findPhoneNumbersInText(text, "IN")) {
    if (!m.number.isValid()) continue;
    const raw = text.slice(m.startsAt, m.endsAt);

    if (raw.replace(/\D/g, "").length < 10 || /(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}/.test(raw) || /[,;]/.test(raw)) continue;
    const before = text.slice(Math.max(0, m.startsAt - 40), m.startsAt).toLowerCase();
    const label = /\bhr\b|career|recruit|hiring/.test(before) ? "Hiring" : /fax/.test(before) ? "Fax" : null;
    if (label === "Fax") continue;
    if (!raw.trim().startsWith("+") && !PHONE_CONTEXT.test(before)) continue;
    addPhone(m.number.number, label, label ? 65 : 50);
  }
  return [...found.values()];
}

export function extractContacts(html: string, pageUrl: string, companyDomain: string) {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg").remove();
  const mailtos = $("a[href^='mailto:']").map((_, el) => $(el).attr("href") ?? "").get();
  const tels = $("a[href^='tel:']").map((_, el) => ($(el).attr("href") ?? "").slice(4)).get();
  const text = $("body")
    .find("*")
    .contents()
    .filter((_, n) => n.type === "text")
    .map((_, n) => $(n).text())
    .get()
    .join(" ")
    .replace(/\s+/g, " ");

  const title = $("title").first().text().trim();
  const description = $('meta[name="description"]').attr("content")?.trim() ?? "";
  const links = $("a[href]")
    .map((_, el) => $(el).attr("href") ?? "")
    .get();

  return { contacts: collectContacts({ text, mailtos, tels, pageUrl, companyDomain }), title, description, text: text.slice(0, 6000), links };
}

export function extractContactsFromMarkdown(markdown: string, pageUrl: string, companyDomain: string) {
  const targets = (scheme: string) => [...markdown.matchAll(new RegExp(`${scheme}:([^\\s)\\]>"']+)`, "gi"))].map((m) => m[1]);
  const text = markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const lines = markdown.split(/\r?\n/).map((l) => l.trim());
  const title = (lines.find((l) => /^#{1,2}\s/.test(l)) ?? "").replace(/^#+\s*/, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  const description = lines.find((l) => l.length > 60 && !/^[#!\[|>-]/.test(l)) ?? "";
  return {
    contacts: collectContacts({ text, mailtos: targets("mailto"), tels: targets("tel"), pageUrl, companyDomain }),
    title,
    description: description.slice(0, 300),
    text: text.slice(0, 6000),
  };
}
