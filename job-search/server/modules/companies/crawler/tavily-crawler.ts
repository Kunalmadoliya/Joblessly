import { extractPages, mapSite, type ExtractedPage } from "@/server/integrations/tavily";
import { extractContactsFromMarkdown, type FoundContact } from "./contact-extractor";
import { fetchXml } from "./safe-fetch";
import type { CrawlResult } from "./site-crawler";

const MAP_LIMIT = 20;
export const TAVILY_MAX_PAGES = 10;

const RANKS: RegExp[] = [/contact|reach-?us|get-?in-?touch/i, /career|jobs?\b|hiring|join|work-with/i, /about|team|people|company/i, /office|locations?/i];
const SKIP = /\.(pdf|jpe?g|png|gif|svg|webp|zip|mp4|docx?|xlsx?)$|\/(wp-admin|wp-content|login|signin|sign-in|cart|checkout|tag|category|feed|privacy|terms|cookie|legal)\b/i;
const EXCLUDE_PATHS = ["/blog/.+", "/news/.+", "/wp-content/.*", "/tag/.*", "/category/.*", "/products?/.+", "/shop/.*"];

const GUESSES = ["/contact", "/contact-us", "/careers", "/about", "/about-us"];

const THIN_PAGE_CHARS = 200;
const ADVANCED_MAX_PAGES = 5;
const SITEMAP_SKIP = /\/(blog|news|products?|shop)\/.|\.xml$/i;

const pathKey = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return url;
  }
};

function rank(url: string, homepage: string) {
  if (pathKey(url) === pathKey(homepage)) return -1;
  const path = new URL(url).pathname;
  const i = RANKS.findIndex((r) => r.test(path));
  const depth = path.split("/").filter(Boolean).length;
  return (i === -1 ? RANKS.length : i) * 10 + depth;
}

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

export function pagesFromSitemap(xml: string) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((m) => m[1].replace(/&amp;/g, "&")).filter((u) => !SITEMAP_SKIP.test(u)).slice(0, 500);
}

// Sites drawn by JavaScript fail or come back almost empty in basic mode. Advanced mode renders them, but costs more, so it only runs then.
async function readPages(urls: string[], homepage: string): Promise<ExtractedPage[]> {
  const pages = new Map((await extractPages(urls)).map((p) => [pathKey(p.url), p]));
  const size = (url: string) => pages.get(pathKey(url))?.content.trim().length ?? 0;
  if (size(homepage) >= THIN_PAGE_CHARS) return [...pages.values()];
  const retry = urls.filter((u) => size(u) < THIN_PAGE_CHARS).slice(0, ADVANCED_MAX_PAGES);
  for (const p of await extractPages(retry, "advanced").catch(() => [])) if (p.content.trim().length > size(p.url)) pages.set(pathKey(p.url), p);
  return [...pages.values()];
}

export async function crawlWithTavily(
  homepage: string,
  domain: string,
  opts: { onPage?: (url: string, n: number) => void } = {},
): Promise<CrawlResult> {
  const [mapped, sitemap] = await Promise.all([
    mapSite(homepage, { limit: MAP_LIMIT, excludePaths: EXCLUDE_PATHS }).catch(() => [] as string[]),
    fetchXml(new URL("/sitemap.xml", homepage).toString()).catch(() => null),
  ]);
  const found = mapped.length ? mapped : pagesFromSitemap(sitemap?.html ?? "");
  const pages = await readPages(choosePages(homepage, domain, found), homepage);

  const contacts = new Map<string, FoundContact>();
  const texts: string[] = [];
  let title = "";
  let description = "";
  const home = pathKey(homepage);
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
