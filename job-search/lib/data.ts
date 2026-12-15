import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { activities, companies, contacts, crawlJobs, emails, inboxMessages, pipelineEntries } from "./db/schema";

export async function listPipeline(userId: string) {
  const rows = await db
    .select({
      id: pipelineEntries.id,
      status: pipelineEntries.status,
      notes: pipelineEntries.notes,
      nextFollowUpAt: pipelineEntries.nextFollowUpAt,
      updatedAt: pipelineEntries.updatedAt,
      company: { id: companies.id, name: companies.name, domain: companies.domain, industry: companies.industry, crawlStatus: companies.crawlStatus },
      contact: { id: contacts.id, kind: contacts.kind, value: contacts.value, label: contacts.label },
    })
    .from(pipelineEntries)
    .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
    .leftJoin(contacts, eq(contacts.id, pipelineEntries.contactId))
    .where(eq(pipelineEntries.userId, userId))
    .orderBy(desc(pipelineEntries.updatedAt));
  return rows;
}
export type PipelineRow = Awaited<ReturnType<typeof listPipeline>>[number];

export async function getCompanyForUser(userId: string, companyId: string) {
  const company = await db.query.companies.findFirst({ where: eq(companies.id, companyId) });
  if (!company) return null;
  const [contactRows, entry, sent] = await Promise.all([
    db.query.contacts.findMany({ where: eq(contacts.companyId, companyId), orderBy: (c, { desc }) => [desc(c.confidence)] }),
    db.query.pipelineEntries.findFirst({ where: and(eq(pipelineEntries.userId, userId), eq(pipelineEntries.companyId, companyId)) }),
    db.query.emails.findMany({ where: and(eq(emails.userId, userId), eq(emails.companyId, companyId)), orderBy: (e, { desc }) => [desc(e.createdAt)], limit: 20 }),
  ]);
  const history = entry
    ? await db.query.activities.findMany({ where: eq(activities.entryId, entry.id), orderBy: (a, { desc }) => [desc(a.createdAt)], limit: 50 })
    : [];
  return { company, contacts: contactRows, entry: entry ?? null, emails: sent, history };
}
export type CompanyDetail = NonNullable<Awaited<ReturnType<typeof getCompanyForUser>>>;

export async function listJobs(userId: string) {
  return db
    .select({ id: crawlJobs.id, query: crawlJobs.query, status: crawlJobs.status, error: crawlJobs.error, pagesCrawled: crawlJobs.pagesCrawled, companyId: crawlJobs.companyId, createdAt: crawlJobs.createdAt,
      phone: sql<string | null>`(select c.value from contacts c where c.company_id = "crawl_jobs"."company_id" and c.kind = 'phone' order by (c.value like '+91%') desc, c.confidence desc limit 1)`,
      phones: sql<number>`(select count(*)::int from contacts c where c.company_id = "crawl_jobs"."company_id" and c.kind = 'phone')`,
      emails: sql<number>`(select count(*)::int from contacts c where c.company_id = "crawl_jobs"."company_id" and c.kind = 'email')` })
    .from(crawlJobs)
    .where(eq(crawlJobs.userId, userId))
    .orderBy(desc(crawlJobs.createdAt))
    .limit(20);
}
export type JobRow = Awaited<ReturnType<typeof listJobs>>[number];

export async function listInbox(userId: string, filter: "replies" | "review" | "alerts" | "archived" | "all") {
  const where = {
    replies: and(eq(inboxMessages.userId, userId), eq(inboxMessages.category, "company_reply")),
    review: and(eq(inboxMessages.userId, userId), eq(inboxMessages.needsReview, true)),
    alerts: and(eq(inboxMessages.userId, userId), eq(inboxMessages.category, "job_alert")),
    archived: and(eq(inboxMessages.userId, userId), inArray(inboxMessages.category, ["noise"])),
    all: eq(inboxMessages.userId, userId),
  }[filter];
  return db
    .select({
      id: inboxMessages.id,
      fromAddress: inboxMessages.fromAddress,
      threadId: inboxMessages.gmailThreadId,
      subject: inboxMessages.subject,
      snippet: inboxMessages.snippet,
      receivedAt: inboxMessages.receivedAt,
      category: inboxMessages.category,
      outcome: inboxMessages.outcome,
      confidence: inboxMessages.confidence,
      decidedBy: inboxMessages.decidedBy,
      needsReview: inboxMessages.needsReview,
      archived: inboxMessages.archived,
      companyName: companies.name,
      companyId: inboxMessages.companyId,
    })
    .from(inboxMessages)
    .leftJoin(companies, eq(companies.id, inboxMessages.companyId))
    .where(where)
    .orderBy(desc(inboxMessages.receivedAt))
    .limit(100);
}
export type InboxRow = Awaited<ReturnType<typeof listInbox>>[number];
