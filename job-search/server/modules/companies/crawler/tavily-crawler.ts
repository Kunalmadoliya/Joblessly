import { extractPages, mapSite } from "@/server/integrations/tavily";
import { extractContactsFromMarkdown, type FoundContact } from "./contact-extractor";
import type { CrawlResult } from "./site-crawler";

// Read a company's site through Tavily: map it, then read the pages most likely to list
// contacts. At most 20 pages found (2 credits) and 10 pages read (2 credits).

const MAP_LIMIT = 20;
export const TAVILY_MAX_PAGES = 10;

/** Pages that list contacts, best first. */
const RANKS: RegExp[] = [/contact|reach-?us|get-?in-?touch/i, /career|jobs?\b|hiring|join|work-with/i, /about|team|people|company/i, /office|locations?/i];
const SKIP = /\.(pdf|jpe?g|png|gif|svg|webp|zip|mp4|docx?|xlsx?)$|\/(wp-admin|wp-content|login|signin|sign-in|cart|checkout|tag|category|feed|privacy|terms|cookie|legal)\b/i;
const EXCLUDE_PATHS = ["/blog/.+", "/news/.+", "/wp-content/.*", "/tag/.*", "/category/.*", "/products?/.+", "/shop/.*"];

/** Paths many sites use. If one doesn't exist, reading it fails, and failed reads cost nothing. */
const GUESSES = ["/contact", "/contact-us", "/careers", "/about", "/about-us"];

const pathKey = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return url;
  }
};

/** Score a URL: lower is better. The homepage first, then contact, careers, about, office pages. */
function rank(url: string, homepage: string) {
  if (pathKey(url) === pathKey(homepage)) return -1;
  const path = new URL(url).pathname;
  const i = RANKS.findIndex((r) => r.test(path));
  const depth = path.split("/").filter(Boolean).length;
  return (i === -1 ? RANKS.length : i) * 10 + depth;
}

/** Choose the pages to read: the homepage, the best mapped pages, then common guesses. */
export function choosePages(homepage: string, domain: string, mapped: string[], max = TAVILY_MAX_PAGES) {
  const origin = new URL(homepage).origin;
  const onSite = (u: URL) => {
    const host = u.hostname.replace(/^www\./, "");
    return host === domain || host.endsWith(`.${domain}`);
  };
  const candidates = new Map<string, string>();
  for (const raw of [homepage, ...mapped]) {
    try {
      const u = new URL(raw, origin);
      if (!/^https?:$/.test(u.protocol) || !onSite(u) || SKIP.test(u.pathname)) continue;
      u.hash = "";
      u.search = "";
      const key = pathKey(u.toString());
      if (!candidates.has(key)) candidates.set(key, u.toString());
    } catch {}
  }
  const chosen = [...candidates.values()].sort((a, b) => rank(a, homepage) - rank(b, homepage)).slice(0, max);
  // Only useful pages earn the guesses a place: don't spend a slot when the map already found that kind of page.
  for (const g of GUESSES) {
    if (chosen.length >= max) break;
    const url = origin + g;
    const kind = RANKS.findIndex((r) => r.test(g));
    if (!candidates.has(pathKey(url)) && !chosen.some((c) => RANKS[kind]?.test(new URL(c).pathname))) {
      chosen.push(url);
      candidates.set(pathKey(url), url);
    }
  }
  return chosen;
}

export async function crawlWithTavily(
  homepage: string,
  domain: string,
  opts: { onPage?: (url: string, n: number) => void } = {},
): Promise<CrawlResult> {
  // A failed map isn't fatal: the homepage and the guesses still get read.
  const mapped = await mapSite(homepage, { limit: MAP_LIMIT, excludePaths: EXCLUDE_PATHS }).catch(() => [] as string[]);
  const pages = await extractPages(choosePages(homepage, domain, mapped));

  const contacts = new Map<string, FoundContact>();
  const texts: string[] = [];
  let title = "";
  let description = "";
  const home = pathKey(homepage);
  // Read the homepage first, so its title and description describe the company.
  pages.sort((a, b) => Number(pathKey(b.url) === home) - Number(pathKey(a.url) === home));

  pages.forEach((page, i) => {
    opts.onPage?.(page.url, i + 1);
    const out = extractContactsFromMarkdown(page.content, page.url, domain);
    if (i === 0) {
      title = out.title;
      description = out.description;
    }
    if (texts.join(" ").length < 12_000) texts.push(out.text.slice(0, 3000));
    for (const c of out.contacts) {
      const k = `${c.kind}:${c.value}`;
      const prev = contacts.get(k);
      if (!prev || prev.confidence < c.confidence) contacts.set(k, c);
    }
  });

  return { contacts: [...contacts.values()], pages: pages.length, siteText: texts.join("\n\n"), title, description };
}
