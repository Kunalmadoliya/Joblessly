import { and, asc, count, desc, eq, gt, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { activities, companies, contacts, crawlJobs, emails, pipelineEntries } from "@/lib/db/schema";
import { isDomainTakenDown } from "@/server/modules/directory/directory.repository";
import { roleLabelFor } from "@/server/modules/directory/directory-rules";
import { mergeDuplicateContacts } from "./contact-rows";
import { dropRepeatedPhones, phoneCountry } from "./phones";

export type CompanyRow = typeof companies.$inferSelect;
export type ContactRow = Omit<typeof contacts.$inferInsert, "companyId" | "id">;
export type CrawlJobStatus = (typeof crawlJobs.$inferSelect)["status"];
type CrawlJobUpdate = Partial<Pick<typeof crawlJobs.$inferInsert, "status" | "companyId" | "pagesCrawled" | "error">>;

export async function upsertCompanyByDomain(domain: string, name: string): Promise<CompanyRow> {
  const [row] = await db
    .insert(companies)
    .values({ domain, name })
    .onConflictDoUpdate({ target: companies.domain, set: { updatedAt: new Date() } })
    .returning();
  return row;
}

export async function findCompany(companyId: string): Promise<CompanyRow | null> {
  return (await db.query.companies.findFirst({ where: eq(companies.id, companyId) })) ?? null;
}

export async function setCompanyCrawlStatus(companyId: string, crawlStatus: CompanyRow["crawlStatus"], lastCrawledAt?: Date) {
  await db
    .update(companies)
    .set({ crawlStatus, ...(lastCrawledAt ? { lastCrawledAt } : {}) })
    .where(eq(companies.id, companyId));
}

export async function markCompanyCrawlFailed(companyId: string) {
  await db
    .update(companies)
    .set({ crawlStatus: "failed" })
    .where(and(eq(companies.id, companyId), eq(companies.crawlStatus, "crawling")));
}

export async function setCompanySummary(
  companyId: string,
  s: { summary: string; industry: string; sizeHint: string; hiringRoles: string[] },
) {
  await db.update(companies).set(s).where(eq(companies.id, companyId));
}

/** `local` marks a phone the page wrote without its country code, so the country is our reading of it. */
export async function saveContacts(companyId: string, rows: (ContactRow & { local?: string })[]) {
  const unique = mergeDuplicateContacts(rows);
  if (!unique.length) return;
  const company = await findCompany(companyId);
  if (company && (await isDomainTakenDown(company.domain))) return;
  await db
    .insert(contacts)
    .values(unique.map((r) => ({ ...r, companyId, roleLabel: roleLabelFor(r.kind, r.value, r.label ?? null), lastVerifiedAt: new Date() })))
    .onConflictDoUpdate({
      target: [contacts.companyId, contacts.kind, contacts.value],
      set: {
        source: sql`case when ${contacts.source} = 'pattern' then excluded.source else ${contacts.source} end`,
        confidence: sql`greatest(${contacts.confidence}, excluded.confidence)`,
        sourceUrl: sql`coalesce(${contacts.sourceUrl}, excluded.source_url)`,
        verified: sql`${contacts.verified} or excluded.verified`,
        status: sql`case when ${contacts.status} = 'stale' and ${contacts.bounceCount} < 2 then 'active' else ${contacts.status} end`,
        lastVerifiedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  const written = rows.filter((r) => r.kind === "phone" && r.source === "crawled" && !r.local).map((r) => r.value);
  if (company && written.length) await removeMisreadPhones(company, written);
}

/** An earlier search may have saved the same number under the wrong country. The site has now settled it. */
async function removeMisreadPhones(company: CompanyRow, written: string[]) {
  const phones = await db.query.contacts.findMany({
    where: and(eq(contacts.companyId, company.id), eq(contacts.kind, "phone"), ne(contacts.status, "removed")),
    orderBy: (c, { desc }) => [desc(c.confidence)],
  });
  const settled = phones.filter((p) => written.includes(p.value));
  const wrong = phones.filter((p) => !written.includes(p.value) && dropRepeatedPhones([...settled, p], { domain: company.domain, about: company.summary }).length === settled.length);
  if (wrong.length) await db.update(contacts).set({ status: "removed" }).where(inArray(contacts.id, wrong.map((p) => p.id)));
}

export type CompanyReach = { phone: string | null; phones: number; emails: number; numbers: string[] };

/** How each company can be reached: how many numbers and addresses it has, and the one number to call. */
export async function reachOf(companyIds: string[]): Promise<Map<string, CompanyReach>> {
  const ids = [...new Set(companyIds)];
  if (!ids.length) return new Map();
  const rows = await db
    .select({ companyId: contacts.companyId, kind: contacts.kind, value: contacts.value, domain: companies.domain, about: companies.summary })
    .from(contacts)
    .innerJoin(companies, eq(companies.id, contacts.companyId))
    .where(and(inArray(contacts.companyId, ids), ne(contacts.status, "removed")))
    .orderBy(desc(contacts.confidence));
  const byCompany = new Map<string, typeof rows>();
  for (const r of rows) byCompany.set(r.companyId, [...(byCompany.get(r.companyId) ?? []), r]);
  return new Map(
    [...byCompany].map(([id, list]) => {
      const phones = dropRepeatedPhones(list.filter((r) => r.kind === "phone"), list[0]);
      const indian = phones.find((p) => p.value.startsWith("+91"));
      return [id, { phone: (indian ?? phones[0])?.value ?? null, phones: phones.length, emails: list.filter((r) => r.kind === "email").length, numbers: phones.map((p) => p.value) }];
    }),
  );
}

const MINE_PER_PAGE = 8;
export type MyCompaniesFilter = { q?: string; status?: (typeof pipelineEntries.$inferSelect)["status"]; page: number };

/** The user's companies, newest first, a page at a time, with how many are in each stage. */
export async function listMyCompanies(userId: string, { q, status, page }: MyCompaniesFilter) {
  const like = q ? `%${q.replace(/[\\%_]/g, "\\$&")}%` : null;
  const matching = and(eq(pipelineEntries.userId, userId), like ? or(ilike(companies.name, like), ilike(companies.domain, like)) : undefined);
  const byStatus = await db
    .select({ status: pipelineEntries.status, n: count() })
    .from(pipelineEntries)
    .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
    .where(matching)
    .groupBy(pipelineEntries.status);
  const all = byStatus.reduce((sum, r) => sum + r.n, 0);
  const total = status ? (byStatus.find((r) => r.status === status)?.n ?? 0) : all;
  const pages = Math.max(1, Math.ceil(total / MINE_PER_PAGE));
  const at = Math.min(page, pages);
  const rows = await db
    .select({ id: companies.id, name: companies.name, domain: companies.domain, industry: companies.industry, status: pipelineEntries.status, searchedAt: pipelineEntries.createdAt })
    .from(pipelineEntries)
    .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
    .where(and(matching, status ? eq(pipelineEntries.status, status) : undefined))
    .orderBy(desc(pipelineEntries.createdAt), asc(companies.id))
    .limit(MINE_PER_PAGE)
    .offset((at - 1) * MINE_PER_PAGE);
  const reach = await reachOf(rows.map((r) => r.id));
  return {
    rows: rows.map((r) => ({ ...r, ...(reach.get(r.id) ?? NO_REACH) })),
    page: at,
    pages,
    perPage: MINE_PER_PAGE,
    total,
    counts: { all, ...Object.fromEntries(byStatus.map((r) => [r.status, r.n])) } as { all: number } & Partial<Record<MyCompany["status"], number>>,
  };
}
export const NO_REACH: CompanyReach = { phone: null, phones: 0, emails: 0, numbers: [] };
type MyCompany = typeof pipelineEntries.$inferSelect;

export async function findBestContact(companyId: string) {
  return (
    (await db.query.contacts.findFirst({
      where: and(eq(contacts.companyId, companyId), gt(contacts.confidence, 0), eq(contacts.status, "active")),
      orderBy: (c, { desc }) => [desc(c.confidence)],
    })) ?? null
  );
}

export async function createCrawlJob(userId: string, query: string) {
  const [row] = await db.insert(crawlJobs).values({ userId, query }).returning({ id: crawlJobs.id });
  return row.id;
}

export async function findCrawlJobCompanyId(userId: string, jobId: string) {
  const row = await db.query.crawlJobs.findFirst({
    where: and(eq(crawlJobs.id, jobId), eq(crawlJobs.userId, userId)),
    columns: { companyId: true },
  });
  return row?.companyId ?? null;
}

export async function updateCrawlJob(userId: string, jobId: string, set: CrawlJobUpdate) {
  await db
    .update(crawlJobs)
    .set(set)
    .where(and(eq(crawlJobs.id, jobId), eq(crawlJobs.userId, userId)));
}

export async function listCrawlJobs(userId: string) {
  const jobs = await db
    .select({
      id: crawlJobs.id,
      query: crawlJobs.query,
      status: crawlJobs.status,
      error: crawlJobs.error,
      pagesCrawled: crawlJobs.pagesCrawled,
      companyId: crawlJobs.companyId,
      createdAt: crawlJobs.createdAt,
      /** The job this company was scanned for, when it came from a job alert. */
      role: sql<string | null>`(select p.role from job_postings p where p.user_id = "crawl_jobs"."user_id" and lower(p.company_name) = lower("crawl_jobs"."query") order by p.match_score desc, p.created_at desc limit 1)`,
    })
    .from(crawlJobs)
    .where(eq(crawlJobs.userId, userId))
    .orderBy(desc(crawlJobs.createdAt))
    .limit(60);
  const reach = await reachOf(jobs.flatMap((j) => j.companyId ?? []));
  return jobs.map((j) => ({ ...j, ...((j.companyId && reach.get(j.companyId)) || NO_REACH) }));
}

export async function findCompanyDetailForUser(userId: string, companyId: string) {
  const company = await findCompany(companyId);
  if (!company) return null;
  const [contactRows, entry, sent] = await Promise.all([
    db.query.contacts.findMany({ where: and(eq(contacts.companyId, companyId), ne(contacts.status, "removed")), orderBy: (c, { desc }) => [desc(c.confidence)] }),
    db.query.pipelineEntries.findFirst({ where: and(eq(pipelineEntries.userId, userId), eq(pipelineEntries.companyId, companyId)) }),
    db.query.emails.findMany({
      where: and(eq(emails.userId, userId), eq(emails.companyId, companyId)),
      orderBy: (e, { desc }) => [desc(e.createdAt)],
      limit: 20,
    }),
  ]);
  const history = entry
    ? await db.query.activities.findMany({
        where: and(eq(activities.entryId, entry.id), eq(activities.userId, userId)),
        orderBy: (a, { desc }) => [desc(a.createdAt)],
        limit: 50,
      })
    : [];
  const shown = dropRepeatedPhones(contactRows, { domain: company.domain, about: company.summary });
  return {
    company,
    contacts: shown.map((c) => ({ ...c, country: c.kind === "phone" ? phoneCountry(c.value) : null })),
    entry: entry ?? null,
    emails: sent,
    history,
  };
}
