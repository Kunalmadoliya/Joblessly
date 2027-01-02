import * as cheerio from "cheerio";
import OpenAI from "openai";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { z } from "zod";
import { isJunkEmail, labelForEmail } from "./crawler/contact-extractor";
import { normalizeDomain } from "./crawler/domain";
import { fetchHtml } from "./crawler/safe-fetch";
import { countryOfDomain, hasCountryCode, mostCommonCountry, phonesInText, readFullPhone, readLocalPhone } from "./phones";
import { env, features } from "@/lib/env";
import { OPENAI_TIMEOUT_MS } from "@/server/integrations/openai";

export type WebContact = { kind: "phone" | "email"; value: string; label: string | null; sourceUrl: string; confidence: number };
export type WebLookup = { website: string | null; contacts: WebContact[] };

const g = globalThis as unknown as { __openaiWeb?: OpenAI };
const client = () => (g.__openaiWeb ??= new OpenAI({ apiKey: env().OPENAI_API_KEY, timeout: OPENAI_TIMEOUT_MS, maxRetries: 1 }));

export const webSearchEnabled = () => features.openai();

const reply = z.object({
  website: z.string().nullable().optional(),
  contacts: z
    .array(
      z.object({
        kind: z.enum(["phone", "email"]),
        value: z.string(),
        label: z.string().nullable().optional(),
        source_url: z.string(),
      }),
    )
    .default([]),
});

const EMAIL = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,24}$/i;

function firstJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return {};
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return {};
  }
}

export async function webLookup(company: string, domain?: string | null): Promise<WebLookup> {
  if (!webSearchEnabled()) return { website: null, contacts: [] };
  const res = await client().responses.create({
    model: env().OPENAI_MODEL,
    tools: [{ type: "web_search" }],
    input: [
      `Search the web for the company "${company}"${domain ? ` (website ${domain})` : ""}, most likely based in India.`,
      "Find its official website and the phone numbers and email addresses it publicly lists for contact, careers or HR.",
      "Use only what appears on real pages: the company's own site first, then its job listings or official social profiles. Never guess or construct an address.",
      "Every number and address must be one this exact company publishes as its own. Skip numbers of other businesses with a similar name, government or directory helplines, and the forwarding numbers that sites like JustDial or IndiaMART show. Give the URL of a web page (not an image or PDF) where the value is written.",
      'Reply with JSON only: {"website": "example.com" | null, "contacts": [{"kind": "phone" | "email", "value": "...", "label": "HR" | "Careers" | "General" | null, "source_url": "https://page-where-you-saw-it"}]}',
    ].join("\n"),
  });

  const parsed = reply.safeParse(firstJson(res.output_text ?? ""));
  if (!parsed.success) return { website: null, contacts: [] };

  const website = parsed.data.website ? normalizeDomain(parsed.data.website) : null;
  const candidates = toCandidates(parsed.data.contacts, website);
  const contacts = await verifyWebContacts(candidates, { company, domain: domain ?? null, website }, fetchPageText);
  return { website, contacts: contacts.slice(0, 12) };
}

export type Candidate = { contact: WebContact; needle: string };

function toCandidates(raw: z.infer<typeof reply>["contacts"], website: string | null): Candidate[] {
  const seen = new Set<string>();
  const out: Candidate[] = [];
  for (const c of raw) {
    if (!/^https?:\/\//.test(c.source_url)) continue;
    if (c.kind === "email") {
      const value = c.value.trim().toLowerCase();
      if (!EMAIL.test(value) || isJunkEmail(value) || seen.has(value)) continue;
      seen.add(value);
      const [local, host] = value.split("@");
      const own = website ? host === website || host.endsWith(`.${website}`) : false;
      const { label, boost } = labelForEmail(local);
      out.push({
        contact: { kind: "email", value, label: label ?? c.label ?? null, sourceUrl: c.source_url, confidence: Math.min(90, (own ? 50 : 30) + boost) },
        needle: flatten(value),
      });
    } else {
      const value = hasCountryCode(c.value) ? readFullPhone(c.value) : readLocalPhone(c.value, countryOfDomain(website));
      const phone = value ? parsePhoneNumberFromString(value) : undefined;
      if (!value || !phone || seen.has(value)) continue;
      seen.add(value);
      out.push({ contact: { kind: "phone", value, label: c.label ?? null, sourceUrl: c.source_url, confidence: 55 }, needle: String(phone.nationalNumber) });
    }
  }
  return out;
}

const COMPANY_SUFFIX = /\b(private|pvt|limited|ltd|llp|inc|corp(oration)?|co|company|technologies|technology|tech|solutions|services|india|group|the)\b\.?/g;
const NEAR_CHARS = 250;

export function companyTokens(company: string, domains: (string | null)[]): string[] {
  const tokens = new Set<string>();
  const core = company.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(COMPANY_SUFFIX, " ").replace(/\s+/g, " ").trim();
  if (core.length >= 3) tokens.add(core);
  for (const d of domains) {
    const label = d?.split(".")[0];
    if (label && label.length >= 3) tokens.add(label);
  }
  return [...tokens];
}

const flatten = (s: string) => s.toLowerCase().replace(/[\s\-().\/]+/g, "");

const onSite = (url: string, site: string | null) => {
  if (!site) return false;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host === site || host.endsWith(`.${site}`);
  } catch {
    return false;
  }
};

export async function verifyWebContacts(
  candidates: Candidate[],
  who: { company: string; domain: string | null; website: string | null },
  fetchText: (url: string) => Promise<string | null>,
): Promise<WebContact[]> {
  const urls = [...new Set(candidates.map((c) => c.contact.sourceUrl))].slice(0, 8);
  const pages = new Map(await Promise.all(urls.map(async (u) => [u, await fetchText(u).catch(() => null)] as const)));
  const tokens = companyTokens(who.company, [who.domain, who.website]).map(flatten);
  const out: WebContact[] = [];
  for (const c of candidates) {
    const own = onSite(c.contact.sourceUrl, who.domain) || onSite(c.contact.sourceUrl, who.website);
    const text = pages.get(c.contact.sourceUrl);
    if (!text) continue;
    const flat = flatten(text);
    const at = flat.indexOf(c.needle);
    if (at < 0) continue;
    if (!own) {
      const near = flat.slice(Math.max(0, at - NEAR_CHARS), at + c.needle.length + NEAR_CHARS);
      if (!tokens.some((t) => near.includes(t))) continue;
    }
    const confidence = own ? Math.min(90, c.contact.confidence + 10) : Math.max(30, c.contact.confidence - 10);
    if (c.contact.kind === "phone") {
      const value = phoneAsWritten(text, flat, at, c.needle, own ? (who.domain ?? who.website) : null);
      if (value) out.push({ ...c.contact, value, confidence });
      continue;
    }
    out.push({ ...c.contact, confidence });
  }
  return out;
}

// The search model reformats numbers and can get the country code wrong (a page's
// "+91 7275128646" came back as "+1 727 512 8646"). Take the number as the page writes it.
function phoneAsWritten(text: string, flat: string, at: number, national: string, site: string | null): string | null {
  const home = countryOfDomain(site);
  const found = phonesInText(text, home).map((p) => p.raw);
  const full = found.filter(hasCountryCode).map(readFullPhone).filter((p) => p !== null);
  const same = full.find((p) => p.endsWith(national));
  if (same) return same;
  const cc = /\+(\d{1,3})$/.exec(flat.slice(Math.max(0, at - 4), at))?.[1];
  if (cc) return readFullPhone(`+${cc}${national}`);
  const written = found.find((raw) => raw.replace(/\D/g, "").endsWith(national)) ?? national;
  return readLocalPhone(written, home ?? mostCommonCountry(full));
}

async function fetchPageText(url: string): Promise<string | null> {
  const page = await fetchHtml(url);
  if (!page) return null;
  const $ = cheerio.load(page.html);
  $("script, style, noscript, svg").remove();
  const tels = $("a[href^='tel:'], a[href^='mailto:']").map((_, el) => $(el).attr("href") ?? "").get().join(" ");
  const text = $("body")
    .find("*")
    .contents()
    .filter((_, n) => n.type === "text")
    .map((_, n) => $(n).text())
    .get()
    .join(" ");
  return `${text} ${tels}`;
}

export const webContactsToRows = (found: WebContact[]) =>
  found.map((c) => ({
    kind: c.kind,
    value: c.value,
    label: c.label,
    sourceUrl: c.sourceUrl,
    confidence: c.confidence,
    verified: false,
    source: "web" as const,
  }));
