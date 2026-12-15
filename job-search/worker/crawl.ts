import type { Job } from "bullmq";
import { and, eq, gt } from "drizzle-orm";
import { aiEnabled, guessDomain, summarizeCompany } from "../lib/ai";
import { crawlSite } from "../lib/crawler/crawl";
import { normalizeDomain, resolveDomain } from "../lib/crawler/domain";
import { db } from "../lib/db";
import { companies, contacts, crawlJobs } from "../lib/db/schema";
import { guessRoleAddresses } from "../lib/mail/patterns";
import { webLookup, webSearchEnabled, type WebLookup } from "../lib/search/web";
import { fromWeb, saveContacts, type ContactRow as Row } from "../lib/contacts";
import { ensureEntry } from "../lib/pipeline";
import { publish } from "../lib/queue/events";
import type { CrawlJob } from "../lib/queue";
import { refund } from "../lib/billing/quota";

const FRESH_FOR_MS = 7 * 86_400_000;

export async function processCrawl(job: Job<CrawlJob>) {
  const { jobId, userId, query } = job.data;
  const step = async (status: (typeof crawlJobs.$inferSelect)["status"], message: string, companyId: string | null = null, extra: Partial<typeof crawlJobs.$inferInsert> = {}) => {
    await db.update(crawlJobs).set({ status, ...(companyId ? { companyId } : {}), ...extra }).where(eq(crawlJobs.id, jobId));
    await publish(userId, { type: "crawl.progress", jobId, status, message, companyId });
  };

  try {

    await step("resolving", `Looking for ${query}'s website`);
    const known = job.data.domain ? normalizeDomain(job.data.domain) : normalizeDomain(query);
    const aiGuess = !known && aiEnabled() ? await guessDomain(query) : null;
    let site = await resolveDomain(known ?? query, aiGuess);
    let web: WebLookup | null = null;
    if (!site && webSearchEnabled()) {
      await step("resolving", `Searching the web for ${query}`);
      web = await webLookup(query).catch(() => null);
      if (web?.website) site = await resolveDomain(web.website, web.website);
    }
    if (!site) throw new Error(`Couldn't find a website for "${query}". Try the Google searches below, or search with the website, like acme.in.`);

    const displayName = known && known === normalizeDomain(query) ? site.domain.split(".")[0] : query.trim();
    const [company] = await db
      .insert(companies)
      .values({ domain: site.domain, name: displayName.charAt(0).toUpperCase() + displayName.slice(1) })
      .onConflictDoUpdate({ target: companies.domain, set: { updatedAt: new Date() } })
      .returning();

    const fresh = company.crawlStatus === "done" && company.lastCrawledAt && Date.now() - company.lastCrawledAt.getTime() < FRESH_FOR_MS;
    if (!fresh) {
      await db.update(companies).set({ crawlStatus: "crawling" }).where(eq(companies.id, company.id));
      await step("crawling", `Reading ${site.domain}`, company.id);
      const result = await crawlSite(site.homepage, site.domain, {
        onPage: (url, n) => {
          db.update(crawlJobs).set({ pagesCrawled: n }).where(eq(crawlJobs.id, jobId)).execute().catch(() => undefined);
          if (n % 3 === 1) publish(userId, { type: "crawl.progress", jobId, status: "crawling", message: `Read ${n} page${n > 1 ? "s" : ""}: ${new URL(url).pathname}`, companyId: company.id }).catch(() => undefined);
        },
      });
      await db.update(crawlJobs).set({ pagesCrawled: result.pages }).where(eq(crawlJobs.id, jobId));

      const guesses = await guessRoleAddresses(site.domain);
      const rows: Row[] = [
        ...result.contacts.map((c) => ({ ...c, source: "crawled" as const, verified: c.kind === "phone" })),
        ...guesses.map((g) => ({ kind: "email" as const, value: g.value, label: g.label, sourceUrl: null, confidence: g.confidence, verified: g.verified, source: "pattern" as const })),
      ];
      const crawledPhones = result.contacts.some((c) => c.kind === "phone");
      const crawledEmails = result.contacts.some((c) => c.kind === "email");
      if ((!crawledPhones || !crawledEmails) && webSearchEnabled()) {
        await step("crawling", `The site lists few contacts. Searching the web for ${company.name}`, company.id);
        web ??= await webLookup(company.name, site.domain).catch(() => null);
        rows.push(...fromWeb(web?.contacts ?? []));
      }
      await saveContacts(company.id, rows);
      const phones = rows.filter((c) => c.kind === "phone").length;
      const emailsFound = rows.filter((c) => c.kind === "email").length;
      await publish(userId, { type: "contacts.found", companyId: company.id, phones, emails: emailsFound });

      if (aiEnabled() && result.siteText) {
        await step("enriching", `Writing a summary of ${company.name}`, company.id, { pagesCrawled: result.pages });
        const s = await summarizeCompany({ name: company.name, domain: site.domain, title: result.title, description: result.description, siteText: result.siteText }).catch(() => null);
        if (s) {
          await db.update(companies).set({ summary: s.summary, industry: s.industry, sizeHint: s.sizeHint, hiringRoles: s.hiringRoles }).where(eq(companies.id, company.id));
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
    await step("done", fresh ? `${company.name} was read recently, so we used that result` : `Done: ${company.name} is on your board`, company.id);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Crawl failed.";
    const final = job.attemptsMade + 1 >= (job.opts.attempts ?? 1) || message.startsWith("Couldn't find");
    if (final) {
      await step("failed", message, null, { error: message });
      if (job.data.credit) await refund(userId, job.data.credit).catch(() => undefined);
      return;
    }
    throw err;
  }
}
