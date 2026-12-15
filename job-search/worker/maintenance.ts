import type { Job } from "bullmq";
import { and, eq, isNotNull, lt, sql } from "drizzle-orm";
import { db } from "../lib/db";
import { companies, crawlJobs, pipelineEntries, userProfiles } from "../lib/db/schema";
import { logActivity } from "../lib/pipeline";
import { crawlQueue, inboxQueue, type MaintenanceJob } from "../lib/queue";
import { publish } from "../lib/queue/events";

export async function processMaintenance(job: Job<MaintenanceJob>) {
  switch (job.data.task) {
    case "inbox-fanout": {

      const users = await db.select({ userId: userProfiles.userId }).from(userProfiles).where(eq(userProfiles.inboxSyncEnabled, true));
      const bucket = Math.floor(Date.now() / 600_000);
      await inboxQueue().addBulk(users.map((u) => ({ name: "sync", data: { userId: u.userId }, opts: { jobId: `inbox-${u.userId}-${bucket}` } })));
      return { users: users.length };
    }
    case "followups": {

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
    case "recrawl-stale": {

      const stale = await db
        .selectDistinctOn([companies.id], { domain: companies.domain, name: companies.name, userId: pipelineEntries.userId })
        .from(companies)
        .innerJoin(pipelineEntries, eq(pipelineEntries.companyId, companies.id))
        .where(sql`${companies.lastCrawledAt} < now() - interval '30 days'`)
        .limit(100);
      for (const s of stale) {
        await db.update(companies).set({ lastCrawledAt: null, crawlStatus: "pending" }).where(eq(companies.domain, s.domain));
        const [row] = await db.insert(crawlJobs).values({ userId: s.userId, query: s.name }).returning({ id: crawlJobs.id });
        await crawlQueue().add("recrawl", { jobId: row.id, userId: s.userId, query: s.name, domain: s.domain }, { jobId: `crawl-${row.id}` });
      }
      return { queued: stale.length };
    }
  }
}
