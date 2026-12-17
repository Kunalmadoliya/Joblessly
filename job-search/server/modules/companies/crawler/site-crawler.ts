import { setTimeout as delay } from "node:timers/promises";
import { extractContacts, type FoundContact } from "./contact-extractor";
import { fetchHtml } from "./safe-fetch";
import { loadRobots } from "./robots";

const PRIORITY = /contact|career|jobs?|hiring|join|about|team|people|hr|reach|office|locations?/i;
const SKIP = /\.(pdf|jpe?g|png|gif|svg|zip|mp4|docx?|xlsx?)$|\/(wp-admin|login|cart|checkout|tag|category)\//i;

export type CrawlResult = {
  contacts: FoundContact[];
  pages: number;
  siteText: string;
  title: string;
  description: string;
};

const sleep = (ms: number) => delay(ms);

export async function crawlSite(
  homepage: string,
  domain: string,
  opts: { maxPages?: number; onPage?: (url: string, n: number) => void } = {},
): Promise<CrawlResult> {
  const maxPages = opts.maxPages ?? 12;
  const origin = new URL(homepage).origin;
  const allowed = await loadRobots(origin);
  const queue: string[] = [homepage, ...["/contact", "/contact-us", "/careers", "/about", "/about-us"].map((p) => origin + p)];
  const seen = new Set<string>();
  const contacts = new Map<string, FoundContact>();
  const texts: string[] = [];
  let title = "";
  let description = "";
  let pages = 0;

  while (queue.length && pages < maxPages) {
    const url = queue.shift()!;
    const key = url.replace(/[#?].*$/, "").replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    const path = new URL(url).pathname;
    if (!allowed(path) || SKIP.test(path)) continue;

    const page = await fetchHtml(url).catch(() => null);
    if (pages > 0) await sleep(600);
    if (!page || SKIP.test(new URL(page.url).pathname)) continue;
    pages++;
    opts.onPage?.(page.url, pages);

    const out = extractContacts(page.html, page.url, domain);
    if (pages === 1) {
      title = out.title;
      description = out.description;
    }
    if (texts.join(" ").length < 12_000) texts.push(out.text.slice(0, 3000));
    for (const c of out.contacts) {
      const k = `${c.kind}:${c.value}`;
      const prev = contacts.get(k);
      if (!prev || prev.confidence < c.confidence) contacts.set(k, c);
    }

    const next: string[] = [];
    for (const href of out.links) {
      try {
        const u = new URL(href, page.url);
        const host = u.hostname.replace(/^www\./, "");
        if (host !== domain || !/^https?:$/.test(u.protocol)) continue;
        next.push(u.toString());
      } catch {}
    }
    next.sort((a, b) => Number(PRIORITY.test(b)) - Number(PRIORITY.test(a)));
    for (const u of next) if (PRIORITY.test(u)) queue.unshift(u);
    else queue.push(u);
  }

  return { contacts: [...contacts.values()], pages, siteText: texts.join("\n\n"), title, description };
}
