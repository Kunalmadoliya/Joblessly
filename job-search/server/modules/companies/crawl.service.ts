import { and, eq, gt } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { aiEnabled, guessDomain, summarizeCompany } from "@/lib/ai";
import { refund } from "@/lib/billing/quota";
import { fromWeb, saveContacts, type ContactRow as Row } from "@/lib/contacts";
import { crawlSite } from "@/lib/crawler/crawl";
import { normalizeDomain, resolveDomain } from "@/lib/crawler/domain";
import { db } from "@/lib/db";
import { companies, contacts, crawlJobs } from "@/lib/db/schema";
import { guessRoleAddresses } from "@/lib/mail/patterns";
import { ensureEntry } from "@/lib/pipeline";
import { publish } from "@/lib/queue/events";
import { webLookup, webSearchEnabled, type WebLookup } from "@/lib/search/web";
import type { CrawlRequested } from "@/server/inngest/events";

const FRESH_FOR_MS = 7 * 86_400_000;

type JobStatus = (typeof crawlJobs.$inferSelect)["status"];

async function setJobStatus(
  data: CrawlRequested,
  status: JobStatus,
  message: string,
  companyId: string | null = null,
  extra: Partial<typeof crawlJobs.$inferInsert> = {},
) {
  await db.update(crawlJobs).set({ status, ...(companyId ? { companyId } : {}), ...extra }).where(eq(crawlJobs.id, data.jobId));
  await publish(data.userId, { type: "crawl.progress", jobId: data.jobId, status, message, companyId });
}

/**
 * Find the company's site, read it, save contacts and a summary, and put it on the user's board.
 * Safe to run twice: companies and contacts are upserted, and a fresh crawl is reused.
 */
export async function runCrawl(data: CrawlRequested) {
  const { jobId, userId, query } = data;

  await setJobStatus(data, "resolving", `Looking for ${query}'s website`);
  const known = data.domain ? normalizeDomain(data.domain) : normalizeDomain(query);
  const aiGuess = !known && aiEnabled() ? await guessDomain(query) : null;
  let site = await resolveDomain(known ?? query, aiGuess);
  let web: WebLookup | null = null;
  if (!site && webSearchEnabled()) {
    await setJobStatus(data, "resolving", `Searching the web for ${query}`);
    web = await webLookup(query).catch(() => null);
    if (web?.website) site = await resolveDomain(web.website, web.website);
  }
  if (!site) {
    // Retrying won't find a site that doesn't exist, so stop here.
    throw new NonRetriableError(`Couldn't find a website for "${query}". Try the Google searches below, or search with the website, like acme.in.`);
  }

  const displayName = known && known === normalizeDomain(query) ? site.domain.split(".")[0] : query.trim();
  const [company] = await db
    .insert(companies)
    .values({ domain: site.domain, name: displayName.charAt(0).toUpperCase() + displayName.slice(1) })
    .onConflictDoUpdate({ target: companies.domain, set: { updatedAt: new Date() } })
    .returning();

  const fresh = company.crawlStatus === "done" && company.lastCrawledAt && Date.now() - company.lastCrawledAt.getTime() < FRESH_FOR_MS;
  if (!fresh) {
    await db.update(companies).set({ crawlStatus: "crawling" }).where(eq(companies.id, company.id));
    await setJobStatus(data, "crawling", `Reading ${site.domain}`, company.id);
    const result = await crawlSite(site.homepage, site.domain, {
      onPage: (url, n) => {
        db.update(crawlJobs).set({ pagesCrawled: n }).where(eq(crawlJobs.id, jobId)).execute().catch(() => undefined);
        if (n % 3 === 1) {
          publish(userId, {
            type: "crawl.progress",
            jobId,
            status: "crawling",
            message: `Read ${n} page${n > 1 ? "s" : ""}: ${new URL(url).pathname}`,
            companyId: company.id,
          }).catch(() => undefined);
        }
      },
    });
    await db.update(crawlJobs).set({ pagesCrawled: result.pages }).where(eq(crawlJobs.id, jobId));

    const guesses = await guessRoleAddresses(site.domain);
    const rows: Row[] = [
      ...result.contacts.map((c) => ({ ...c, source: "crawled" as const, verified: c.kind === "phone" })),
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
    const crawledPhones = result.contacts.some((c) => c.kind === "phone");
    const crawledEmails = result.contacts.some((c) => c.kind === "email");
    if ((!crawledPhones || !crawledEmails) && webSearchEnabled()) {
      await setJobStatus(data, "crawling", `The site lists few contacts. Searching the web for ${company.name}`, company.id);
      web ??= await webLookup(company.name, site.domain).catch(() => null);
      rows.push(...fromWeb(web?.contacts ?? []));
    }
    await saveContacts(company.id, rows);
    const phones = rows.filter((c) => c.kind === "phone").length;
    const emailsFound = rows.filter((c) => c.kind === "email").length;
    await publish(userId, { type: "contacts.found", companyId: company.id, phones, emails: emailsFound });

    if (aiEnabled() && result.siteText) {
      await setJobStatus(data, "enriching", `Writing a summary of ${company.name}`, company.id, { pagesCrawled: result.pages });
      const s = await summarizeCompany({
        name: company.name,
        domain: site.domain,
        title: result.title,
        description: result.description,
        siteText: result.siteText,
      }).catch(() => null);
      if (s) {
        await db
          .update(companies)
          .set({ summary: s.summary, industry: s.industry, sizeHint: s.sizeHint, hiringRoles: s.hiringRoles })
          .where(eq(companies.id, company.id));
        await publish(userId, { type: "company.enriched", companyId: company.id });
      }
    }
    await db.update(companies).set({ crawlStatus: "done", lastCrawledAt: new Date() }).where(eq(companies.id, company.id));
  }

  const best = await db.query.contacts.findFirst({
    where: and(eq(contacts.companyId, company.id), gt(contacts.confidence, 0)),
    orderBy: (c, { desc }) => [desc(c.confidence)],
  });
  await ensureEntry(userId, company.id, best?.id);
  await setJobStatus(
    data,
    "done",
    fresh ? `${company.name} was read recently, so we used that result` : `Done: ${company.name} is on your board`,
    company.id,
  );
}

/** Called once, after the last retry fails: mark the job failed and give the credit back. */
export async function failCrawl(data: CrawlRequested, message: string) {
  await setJobStatus(data, "failed", message, null, { error: message });
  if (data.credit) await refund(data.userId, data.credit).catch(() => undefined);
}
