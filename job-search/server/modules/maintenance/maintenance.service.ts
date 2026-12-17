import { and, eq, isNotNull, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, crawlJobs, pipelineEntries, user, userProfiles } from "@/lib/db/schema";
import { logActivity } from "@/server/modules/pipeline/pipeline.service";
import { publish } from "@/server/realtime/publish";
import { inngest } from "@/server/inngest/client";
import { crawlRequested, inboxSyncRequested } from "@/server/inngest/events";

/** Queue an inbox sync for every user who turned it on (blocked accounts excluded). One event per user per 10-minute slot. */
export async function fanOutInboxSync() {
  const users = await db
    .select({ userId: userProfiles.userId })
    .from(userProfiles)
    .innerJoin(user, eq(user.id, userProfiles.userId))
    .where(and(eq(userProfiles.inboxSyncEnabled, true), eq(user.banned, false)));
  if (!users.length) return { users: 0 };
  const slot = Math.floor(Date.now() / 600_000);
  await inngest.send(users.map((u) => inboxSyncRequested.create({ userId: u.userId }, { id: `inbox-${u.userId}-${slot}` })));
  return { users: users.length };
}

/** Remind users to follow up on companies that haven't replied. */
export async function remindFollowUps() {
  const due = await db
    .select({ id: pipelineEntries.id, userId: pipelineEntries.userId, name: companies.name })
    .from(pipelineEntries)
    .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
    .where(and(eq(pipelineEntries.status, "awaiting"), isNotNull(pipelineEntries.nextFollowUpAt), lt(pipelineEntries.nextFollowUpAt, new Date())));
  for (const d of due) {
    await db.update(pipelineEntries).set({ nextFollowUpAt: new Date(Date.now() + 5 * 86_400_000) }).where(eq(pipelineEntries.id, d.id));
    await logActivity(d.userId, d.id, "note", "No reply yet. Time to follow up.");
    await publish(d.userId, { type: "followup.due", entryId: d.id, companyName: d.name });
  }
  return { due: due.length };
}

/** Re-read companies last crawled over 30 days ago. Free for the user: no credit is taken. */
export async function recrawlStaleCompanies() {
  const stale = await db
    .selectDistinctOn([companies.id], { domain: companies.domain, name: companies.name, userId: pipelineEntries.userId })
    .from(companies)
    .innerJoin(pipelineEntries, eq(pipelineEntries.companyId, companies.id))
    .where(sql`${companies.lastCrawledAt} < now() - interval '30 days'`)
    .limit(100);
  for (const s of stale) {
    await db.update(companies).set({ lastCrawledAt: null, crawlStatus: "pending" }).where(eq(companies.domain, s.domain));
    const [row] = await db.insert(crawlJobs).values({ userId: s.userId, query: s.name }).returning({ id: crawlJobs.id });
    await inngest.send(crawlRequested.create({ jobId: row.id, userId: s.userId, query: s.name, domain: s.domain }, { id: `crawl-${row.id}` }));
  }
  return { queued: stale.length };
}
