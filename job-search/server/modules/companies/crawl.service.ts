import { features } from "@/lib/env";
import { aiEnabled, guessDomain, summarizeCompany } from "@/server/integrations/openai";
import { commit, refund } from "@/server/modules/billing/billing.service";
import { ensureEntry } from "@/server/modules/pipeline/pipeline.service";
import { publish } from "@/server/realtime/publish";
import type { CrawlRequested } from "@/server/inngest/events";
import {
  findBestContact,
  findCrawlJobCompanyId,
  markCompanyCrawlFailed,
  saveContacts,
  setCompanyCrawlStatus,
  setCompanySummary,
  updateCrawlJob,
  upsertCompanyByDomain,
  type ContactRow,
  type CrawlJobStatus,
} from "./companies.repository";
import { normalizeDomain, resolveDomain } from "./crawler/domain";
import { crawlSite, type CrawlResult } from "./crawler/site-crawler";
import { crawlWithTavily } from "./crawler/tavily-crawler";
import { guessRoleAddresses } from "./role-addresses";
import { webContactsToRows, webLookup, webSearchEnabled, type WebContact } from "./web-lookup";

// The crawl, as separate steps. The crawl-company Inngest function runs them in
// order and saves each result, so a retry resumes at the step that failed.
// Every step is safe to run twice: companies and contacts are upserted.

// A directory entry read in the last 30 days is reused (no new crawl, no Tavily), unless
// its contacts went stale (failed sends or reports): then it is read again.
const FRESH_FOR_MS = 30 * 86_400_000;

export class SiteNotFound extends Error {}

async function report(data: CrawlRequested, status: CrawlJobStatus, message: string, companyId: string | null = null, pagesCrawled?: number) {
  await updateCrawlJob(data.userId, data.jobId, { status, ...(companyId ? { companyId } : {}), ...(pagesCrawled !== undefined ? { pagesCrawled } : {}) });
  await publish(data.userId, { type: "crawl.progress", jobId: data.jobId, status, message, companyId });
}

// ---- Step 1: find the company's website ----

export type ResolvedSite = { domain: string; homepage: string; webContacts: WebContact[] | null; knownDomain: string | null };

export async function resolveSite(data: CrawlRequested): Promise<ResolvedSite> {
  const { query } = data;
  await report(data, "resolving", `Looking for ${query}'s website`);
  const known = data.domain ? normalizeDomain(data.domain) : normalizeDomain(query);
  const aiGuess = !known && aiEnabled() ? await guessDomain(query) : null;
  let site = await resolveDomain(known ?? query, aiGuess);
  let webContacts: WebContact[] | null = null;
  if (!site && webSearchEnabled()) {
    await report(data, "resolving", `Searching the web for ${query}`);
    const web = await webLookup(query).catch(() => null);
    webContacts = web?.contacts ?? null;
    if (web?.website) site = await resolveDomain(web.website, web.website);
  }
  if (!site) throw new SiteNotFound(`Couldn't find a website for "${query}". Try the Google searches below, or search with the website, like acme.in.`);
  return { domain: site.domain, homepage: site.homepage, webContacts, knownDomain: known };
}

// ---- Step 2: save the company; skip the crawl if it was read recently ----

export async function saveCompany(data: CrawlRequested, site: ResolvedSite) {
  const displayName = site.knownDomain && site.knownDomain === normalizeDomain(data.query) ? site.domain.split(".")[0] : data.query.trim();
  const company = await upsertCompanyByDomain(site.domain, displayName.charAt(0).toUpperCase() + displayName.slice(1));
  const recent = company.crawlStatus === "done" && !!company.lastCrawledAt && Date.now() - company.lastCrawledAt.getTime() < FRESH_FOR_MS;
  const fresh = recent && Boolean(await findBestContact(company.id));
  return { companyId: company.id, name: company.name, fresh };
}

// ---- Step 3: read the site's pages ----

export async function readSite(data: CrawlRequested, site: ResolvedSite, companyId: string): Promise<CrawlResult> {
  await setCompanyCrawlStatus(companyId, "crawling");
  await report(data, "crawling", `Reading ${site.domain}`, companyId);
  const onPage = (url: string, n: number) => {
    updateCrawlJob(data.userId, data.jobId, { pagesCrawled: n }).catch(() => undefined);
    if (n % 3 === 1) {
      publish(data.userId, {
        type: "crawl.progress",
        jobId: data.jobId,
        status: "crawling",
        message: `Read ${n} page${n > 1 ? "s" : ""}: ${new URL(url).pathname}`,
        companyId,
      }).catch(() => undefined);
    }
  };
  // Tavily reads the site when it's set up. If it fails or reads nothing, our own crawler does.
  let result: CrawlResult | null = null;
  if (features.tavily()) {
    result = await crawlWithTavily(site.homepage, site.domain, { onPage }).catch((err: unknown) => {
      console.warn(`tavily: reading ${site.domain} failed, using our crawler: ${err instanceof Error ? err.message : err}`);
      return null;
    });
    if (result && result.pages === 0) result = null;
  }
  result ??= await crawlSite(site.homepage, site.domain, { onPage });
  await updateCrawlJob(data.userId, data.jobId, { pagesCrawled: result.pages });
  return result;
}

// ---- Step 4: save contacts, adding role addresses and a web search when the site lists few ----

export async function findContacts(
  data: CrawlRequested,
  site: ResolvedSite,
  company: { companyId: string; name: string },
  crawled: CrawlResult["contacts"],
) {
  const guesses = await guessRoleAddresses(site.domain);
  const rows: ContactRow[] = [
    ...crawled.map((c) => ({ ...c, source: "crawled" as const, verified: c.kind === "phone" })),
    ...guesses.map((g) => ({
      kind: "email" as const,
      value: g.value,
      label: g.label,
      sourceUrl: null,
      confidence: g.confidence,
      verified: g.verified,
      source: "pattern" as const,
    })),
  ];
  const hasPhone = crawled.some((c) => c.kind === "phone");
  const hasEmail = crawled.some((c) => c.kind === "email");
  if ((!hasPhone || !hasEmail) && webSearchEnabled()) {
    await report(data, "crawling", `The site lists few contacts. Searching the web for ${company.name}`, company.companyId);
    const webContacts = site.webContacts ?? (await webLookup(company.name, site.domain).catch(() => null))?.contacts ?? [];
    rows.push(...webContactsToRows(webContacts));
  }
  await saveContacts(company.companyId, rows);
  await publish(data.userId, {
    type: "contacts.found",
    companyId: company.companyId,
    phones: rows.filter((c) => c.kind === "phone").length,
    emails: rows.filter((c) => c.kind === "email").length,
  });
}

// ---- Step 5: AI summary (optional; a failure here never fails the crawl) ----

export async function summarize(data: CrawlRequested, site: ResolvedSite, company: { companyId: string; name: string }, result: CrawlResult) {
  if (!aiEnabled() || !result.siteText) return;
  await report(data, "enriching", `Writing a summary of ${company.name}`, company.companyId, result.pages);
  const s = await summarizeCompany({
    name: company.name,
    domain: site.domain,
    title: result.title,
    description: result.description,
    siteText: result.siteText,
  }).catch(() => null);
  if (!s) return;
  await setCompanySummary(company.companyId, s);
  await publish(data.userId, { type: "company.enriched", companyId: company.companyId });
}

// ---- Step 6: mark done and put the company on the user's board ----

export async function finishCrawl(data: CrawlRequested, company: { companyId: string; name: string; fresh: boolean }) {
  if (!company.fresh) await setCompanyCrawlStatus(company.companyId, "done", new Date());
  await commit(data.userId, data.credit);
  const best = await findBestContact(company.companyId);
  await ensureEntry(data.userId, company.companyId, best?.id);
  await report(
    data,
    "done",
    company.fresh ? `${company.name} was read recently, so we used that result` : `Done: ${company.name} is on your board`,
    company.companyId,
  );
}

/** Called once, after the last retry fails: mark the job failed and give the credit back. */
export async function failCrawl(data: CrawlRequested, message: string) {
  const companyId = await findCrawlJobCompanyId(data.userId, data.jobId);
  if (companyId) await markCompanyCrawlFailed(companyId);
  await updateCrawlJob(data.userId, data.jobId, { status: "failed", error: message });
  await publish(data.userId, { type: "crawl.progress", jobId: data.jobId, status: "failed", message, companyId: null });
  if (data.credit) await refund(data.userId, data.credit).catch(() => undefined);
}
