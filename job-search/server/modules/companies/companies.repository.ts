import { and, desc, eq, gt, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { activities, companies, contacts, crawlJobs, emails, pipelineEntries } from "@/lib/db/schema";
import { isDomainTakenDown } from "@/server/modules/directory/directory.repository";
import { roleLabelFor } from "@/server/modules/directory/directory-rules";
import { mergeDuplicateContacts } from "./contact-rows";

// Database access for companies, their contacts, and crawl jobs.
// Companies and contacts are shared by all users (one crawl serves everyone);
// crawl jobs, board entries and emails are per user and always scoped by userId.

export type CompanyRow = typeof companies.$inferSelect;
export type ContactRow = Omit<typeof contacts.$inferInsert, "companyId" | "id">;
export type CrawlJobStatus = (typeof crawlJobs.$inferSelect)["status"];
type CrawlJobUpdate = Partial<Pick<typeof crawlJobs.$inferInsert, "status" | "companyId" | "pagesCrawled" | "error">>;

// ---- Companies (shared) ----

/** Insert a company, or return the existing one for that domain. */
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

/** If a failed crawl left the company marked as crawling, mark it failed so it can be crawled again. */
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

// ---- Contacts (shared) ----

/** Upsert contacts. A repeat keeps the highest confidence and the first source URL. */
export async function saveContacts(companyId: string, rows: ContactRow[]) {
  const unique = mergeDuplicateContacts(rows);
  if (!unique.length) return;
  // A company that asked to be removed gets no contacts saved, from any source.
  const company = await findCompany(companyId);
  if (company && (await isDomainTakenDown(company.domain))) return;
  await db
    .insert(contacts)
    .values(unique.map((r) => ({ ...r, companyId, roleLabel: roleLabelFor(r.kind, r.value, r.label ?? null), lastVerifiedAt: new Date() })))
    .onConflictDoUpdate({
      target: [contacts.companyId, contacts.kind, contacts.value],
      set: {
        confidence: sql`greatest(${contacts.confidence}, excluded.confidence)`,
        sourceUrl: sql`coalesce(${contacts.sourceUrl}, excluded.source_url)`,
        verified: sql`${contacts.verified} or excluded.verified`,
        // Found again: re-checked now. A contact marked stale by reports comes back; one that
        // failed to send twice, or was removed by a takedown, does not.
        status: sql`case when ${contacts.status} = 'stale' and ${contacts.bounceCount} < 2 then 'active' else ${contacts.status} end`,
        lastVerifiedAt: new Date(),
        updatedAt: new Date(),
      },
    });
}

export async function findBestContact(companyId: string) {
  return (
    (await db.query.contacts.findFirst({
      where: and(eq(contacts.companyId, companyId), gt(contacts.confidence, 0), eq(contacts.status, "active")),
      orderBy: (c, { desc }) => [desc(c.confidence)],
    })) ?? null
  );
}

// ---- Crawl jobs (per user) ----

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

/** The user's 60 most recent searches, with contact counts for the result list. */
export async function listCrawlJobs(userId: string) {
  return db
    .select({
      id: crawlJobs.id,
      query: crawlJobs.query,
      status: crawlJobs.status,
      error: crawlJobs.error,
      pagesCrawled: crawlJobs.pagesCrawled,
      companyId: crawlJobs.companyId,
      createdAt: crawlJobs.createdAt,
      phone: sql<string | null>`(select c.value from contacts c where c.company_id = "crawl_jobs"."company_id" and c.kind = 'phone' order by (c.value like '+91%') desc, c.confidence desc limit 1)`,
      phones: sql<number>`(select count(*)::int from contacts c where c.company_id = "crawl_jobs"."company_id" and c.kind = 'phone')`,
      emails: sql<number>`(select count(*)::int from contacts c where c.company_id = "crawl_jobs"."company_id" and c.kind = 'email')`,
    })
    .from(crawlJobs)
    .where(eq(crawlJobs.userId, userId))
    .orderBy(desc(crawlJobs.createdAt))
    .limit(60);
}

// ---- Company page ----

/** A company with its contacts, plus this user's board entry, emails and history for it. */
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
  return { company, contacts: contactRows, entry: entry ?? null, emails: sent, history };
}
