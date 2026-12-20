import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  companies,
  contacts,
  directoryAdds,
  directoryReports,
  directorySignals,
  directoryTakedowns,
  pipelineEntries,
  teaserEvents,
  user,
} from "@/lib/db/schema";
import { DIRECTORY } from "./directory-rules";

// The shared directory (companies and contacts) plus its counts, takedowns and reports.
// Write paths here take only public crawl results, the send worker's failures and users'
// explicit reports. Modules that read Gmail must never import this file (a test checks).

const lower = (s: string) => s.trim().toLowerCase();

/** A company whose domain (or parent domain) has an honoured takedown. */
const takenDown = sql`exists (select 1 from ${directoryTakedowns} t where t.status = 'honored' and (${companies.domain} = t.domain or ${companies.domain} like '%.' || t.domain))`;
const notInList = (userId: string) =>
  sql`not exists (select 1 from ${pipelineEntries} p where p.company_id = ${companies.id} and p.user_id = ${userId})`;
const hasActiveContact = sql`exists (select 1 from ${contacts} c where c.company_id = ${companies.id} and c.status = 'active')`;

const companyFields = {
  id: companies.id,
  name: companies.name,
  domain: companies.domain,
  industry: companies.industry,
  summary: companies.summary,
  hiringRoles: companies.hiringRoles,
  distinctUsers30d: sql<number>`coalesce(${directorySignals.distinctUsers30d}, 0)`,
  outreach30d: sql<number>`coalesce(${directorySignals.outreach30d}, 0)`,
};
export type DirectoryCompany = { id: string; name: string; domain: string; industry: string | null; summary: string | null; hiringRoles: string[]; distinctUsers30d: number; outreach30d: number };

/** Companies at least 3 users added in the last 30 days. Never who added them. */
export async function trendingCompanies(userId: string, limit = 20): Promise<DirectoryCompany[]> {
  return db
    .select(companyFields)
    .from(companies)
    .innerJoin(directorySignals, eq(directorySignals.companyId, companies.id))
    .where(and(gte(directorySignals.distinctUsers30d, DIRECTORY.minUsers), sql`not ${takenDown}`, notInList(userId), hasActiveContact))
    .orderBy(desc(directorySignals.distinctUsers30d))
    .limit(limit);
}

/**
 * Companies that fit the profile: by embedding when we have one, else by keywords in the
 * summary, industry and hiring roles. maxOutreach keeps only under-contacted ones.
 */
export async function matchingCompanies(
  userId: string,
  fit: { vector: number[] | null; keywords: string[] },
  opts: { limit?: number; maxOutreach?: number; includeOwn?: boolean } = {},
): Promise<DirectoryCompany[]> {
  const conds: (SQL | undefined)[] = [sql`not ${takenDown}`, hasActiveContact, eq(companies.crawlStatus, "done")];
  if (!opts.includeOwn) conds.push(notInList(userId));
  if (opts.maxOutreach !== undefined) conds.push(sql`coalesce(${directorySignals.outreach30d}, 0) < ${opts.maxOutreach}`);
  const q = db.select(companyFields).from(companies).leftJoin(directorySignals, eq(directorySignals.companyId, companies.id));
  if (fit.vector) {
    const literal = `[${fit.vector.join(",")}]`;
    return q
      .where(and(...conds, isNotNull(companies.embedding)))
      .orderBy(sql`${companies.embedding} <=> ${literal}::vector`)
      .limit(opts.limit ?? 20);
  }
  const words = fit.keywords.map((k) => k.trim()).filter((k) => k.length >= 3).slice(0, 8);
  if (!words.length) return [];
  const text = sql`lower(coalesce(${companies.summary}, '') || ' ' || coalesce(${companies.industry}, '') || ' ' || ${companies.hiringRoles}::text)`;
  const any = or(...words.map((w) => sql`${text} like ${`%${w.toLowerCase()}%`}`));
  return q
    .where(and(...conds, any))
    .orderBy(desc(companies.lastCrawledAt))
    .limit(opts.limit ?? 20);
}

/** Contacts of these companies, with what the sharing rule needs. Removed ones never come back. */
export async function contactsOf(companyIds: string[]) {
  if (!companyIds.length) return [];
  return db
    .select({
      id: contacts.id,
      companyId: contacts.companyId,
      kind: contacts.kind,
      value: contacts.value,
      label: contacts.label,
      roleLabel: contacts.roleLabel,
      source: contacts.source,
      sourceUrl: contacts.sourceUrl,
      status: contacts.status,
      confidence: contacts.confidence,
      domain: companies.domain,
    })
    .from(contacts)
    .innerJoin(companies, eq(companies.id, contacts.companyId))
    .where(and(inArray(contacts.companyId, companyIds), eq(contacts.status, "active")))
    .orderBy(desc(contacts.confidence));
}

export async function findDirectoryCompany(companyId: string) {
  const [row] = await db
    .select({ id: companies.id, name: companies.name, domain: companies.domain, takenDown: sql<boolean>`${takenDown}` })
    .from(companies)
    .where(eq(companies.id, companyId));
  return row ?? null;
}

export async function isInUserList(userId: string, companyId: string) {
  const [row] = await db
    .select({ id: pipelineEntries.id })
    .from(pipelineEntries)
    .where(and(eq(pipelineEntries.userId, userId), eq(pipelineEntries.companyId, companyId)));
  return Boolean(row);
}

export async function countAddsSince(userId: string, since: Date) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(directoryAdds)
    .where(and(eq(directoryAdds.userId, userId), gte(directoryAdds.createdAt, since)));
  return row?.n ?? 0;
}

export async function insertAdd(userId: string, companyId: string) {
  await db.insert(directoryAdds).values({ userId, companyId }).onConflictDoNothing();
}

// ---- Reports, failed sends and takedowns ----

/** One report per user per contact. Returns the number of distinct reports now. */
export async function reportContact(userId: string, contactId: string, reason: string) {
  await db.insert(directoryReports).values({ userId, contactId, reason: reason.slice(0, 300) }).onConflictDoNothing();
  const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(directoryReports).where(eq(directoryReports.contactId, contactId));
  return row?.n ?? 0;
}

export async function findContact(contactId: string) {
  const [row] = await db.select().from(contacts).where(eq(contacts.id, contactId));
  return row ?? null;
}

export async function markContactStale(contactId: string) {
  await db.update(contacts).set({ status: "stale" }).where(and(eq(contacts.id, contactId), eq(contacts.status, "active")));
}

/**
 * The send worker couldn't deliver to this address (Gmail refused it). Two failures mark the
 * contact stale. From the send result only, never from mailbox content.
 */
export async function recordSendFailure(address: string) {
  await db
    .update(contacts)
    .set({
      bounceCount: sql`${contacts.bounceCount} + 1`,
      status: sql`case when ${contacts.status} = 'active' and ${contacts.bounceCount} + 1 >= ${DIRECTORY.staleAfter} then 'stale' else ${contacts.status} end`,
    })
    .where(and(eq(contacts.kind, "email"), sql`lower(${contacts.value}) = ${lower(address)}`));
}

export async function insertTakedown(domain: string, requestedBy: string | null, reason: string, status: "pending" | "honored") {
  const [row] = await db.insert(directoryTakedowns).values({ domain: lower(domain), requestedBy, reason: reason.slice(0, 500), status }).returning();
  return row;
}

export async function setTakedownStatus(id: string, status: "honored" | "rejected") {
  const [row] = await db.update(directoryTakedowns).set({ status }).where(eq(directoryTakedowns.id, id)).returning();
  return row ?? null;
}

export async function listTakedowns(status: "pending" | "honored" | "rejected" = "pending") {
  return db.select().from(directoryTakedowns).where(eq(directoryTakedowns.status, status)).orderBy(desc(directoryTakedowns.requestedAt)).limit(200);
}

/** Honour a takedown: every contact of the domain (and its subdomains) is removed for good. */
export async function removeContactsForDomain(domain: string) {
  const d = lower(domain);
  await db
    .update(contacts)
    .set({ status: "removed" })
    .where(inArray(contacts.companyId, db.select({ id: companies.id }).from(companies).where(or(eq(companies.domain, d), sql`${companies.domain} like ${`%.${d}`}`))));
}

export async function isDomainTakenDown(domain: string) {
  const d = lower(domain);
  const [row] = await db
    .select({ id: directoryTakedowns.id })
    .from(directoryTakedowns)
    .where(and(eq(directoryTakedowns.status, "honored"), sql`${d} = ${directoryTakedowns.domain} or ${d} like '%.' || ${directoryTakedowns.domain}`))
    .limit(1);
  return Boolean(row);
}

// ---- Nightly and weekly jobs ----

/** Recompute the counts: distinct users who added each company, and outreach emails, in 30 days. */
export async function recomputeSignals(now = new Date()) {
  const since = new Date(now.getTime() - 30 * 86_400_000);
  await db.execute(sql`
    insert into directory_signals (company_id, distinct_users_30d, outreach_30d, updated_at)
    select c.id,
      (select count(distinct p.user_id)::int from pipeline_entries p where p.company_id = c.id and p.created_at >= ${since}),
      (select count(*)::int from contact_outreach_log l join contacts k on k.id = l.contact_id where k.company_id = c.id and l.sent_at >= ${since}),
      ${now}
    from companies c
    on conflict (company_id) do update set
      distinct_users_30d = excluded.distinct_users_30d,
      outreach_30d = excluded.outreach_30d,
      updated_at = excluded.updated_at`);
}

export async function companiesWithoutEmbedding(limit = 100) {
  return db
    .select({ id: companies.id, name: companies.name, summary: companies.summary, industry: companies.industry, hiringRoles: companies.hiringRoles })
    .from(companies)
    .where(and(isNull(companies.embedding), isNotNull(companies.summary)))
    .limit(limit);
}

export async function setCompanyEmbedding(companyId: string, embedding: number[]) {
  await db.update(companies).set({ embedding }).where(eq(companies.id, companyId));
}

/** Active email contacts not checked in 60 days. */
export async function contactsToReverify(now = new Date(), limit = 200) {
  const before = new Date(now.getTime() - DIRECTORY.reverifyAfterDays * 86_400_000);
  return db
    .select({ id: contacts.id, value: contacts.value })
    .from(contacts)
    .where(and(eq(contacts.kind, "email"), eq(contacts.status, "active"), lt(sql`coalesce(${contacts.lastVerifiedAt}, ${contacts.createdAt})`, before)))
    .limit(limit);
}

export async function setContactVerified(contactId: string, ok: boolean, now = new Date()) {
  await db
    .update(contacts)
    .set({ lastVerifiedAt: now, ...(ok ? {} : { status: "stale" as const }) })
    .where(and(eq(contacts.id, contactId), eq(contacts.status, "active")));
}

export async function insertTeaserEvent(userId: string, event: "teaser_viewed" | "teaser_dismissed" | "upgrade_clicked") {
  await db.insert(teaserEvents).values({ userId, event });
}

export async function findAccountEmail(userId: string) {
  const [row] = await db.select({ email: user.email, emailVerified: user.emailVerified }).from(user).where(eq(user.id, userId));
  return row ?? null;
}
