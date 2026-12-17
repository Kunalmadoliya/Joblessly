import OpenAI from "openai";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { z } from "zod";
import { isJunkEmail, labelForEmail } from "./crawler/contact-extractor";
import { normalizeDomain } from "./crawler/domain";
import { env, features } from "@/lib/env";
import { OPENAI_TIMEOUT_MS } from "@/server/integrations/openai";

export type WebContact = { kind: "phone" | "email"; value: string; label: string | null; sourceUrl: string; confidence: number };
export type WebLookup = { website: string | null; contacts: WebContact[] };

const g = globalThis as unknown as { __openaiWeb?: OpenAI };
// Same limits as the main client: a web search runs inside an Inngest step.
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
      "Use only what appears on real pages: the company's site, its job listings, business directories or its official social profiles. Never guess or construct an address.",
      'Reply with JSON only: {"website": "example.com" | null, "contacts": [{"kind": "phone" | "email", "value": "...", "label": "HR" | "Careers" | "General" | null, "source_url": "https://page-where-you-saw-it"}]}',
    ].join("\n"),
  });

  const parsed = reply.safeParse(firstJson(res.output_text ?? ""));
  if (!parsed.success) return { website: null, contacts: [] };

  const website = parsed.data.website ? normalizeDomain(parsed.data.website) : null;
  const seen = new Set<string>();
  const contacts: WebContact[] = [];
  for (const c of parsed.data.contacts) {
    if (!/^https?:\/\//.test(c.source_url)) continue;
    if (c.kind === "email") {
      const value = c.value.trim().toLowerCase();
      if (!EMAIL.test(value) || isJunkEmail(value) || seen.has(value)) continue;
      seen.add(value);
      const [local, host] = value.split("@");
      const own = website ? host === website || host.endsWith(`.${website}`) : false;
      const { label, boost } = labelForEmail(local);
      contacts.push({ kind: "email", value, label: label ?? c.label ?? null, sourceUrl: c.source_url, confidence: Math.min(90, (own ? 50 : 30) + boost) });
    } else {
      const phone = parsePhoneNumberFromString(c.value, "IN");
      if (!phone?.isValid()) continue;
      const value = phone.number;
      if (seen.has(value)) continue;
      seen.add(value);
      contacts.push({ kind: "phone", value, label: c.label ?? null, sourceUrl: c.source_url, confidence: 55 });
    }
  }
  return { website, contacts: contacts.slice(0, 12) };
}

/** Web results as contact rows, marked as coming from the web and not verified. */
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
