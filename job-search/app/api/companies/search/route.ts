import { authed, parseJson } from "@/lib/api";
import { db } from "@/lib/db";
import { crawlJobs } from "@/lib/db/schema";
import { inngest } from "@/server/inngest/client";
import { crawlRequested } from "@/server/inngest/events";
import { publish } from "@/lib/queue/events";
import { spend } from "@/lib/billing/spend";
import { rateLimit } from "@/lib/ratelimit";
import { searchInput } from "@/lib/validators";

export const POST = authed(async ({ user, req }) => {
  const { query } = await parseJson(req, searchInput);
  await rateLimit(`search:${user.id}`, 40, 3600, "company searches an hour");
  const credit = await spend(user.id, "site");
  const [job] = await db.insert(crawlJobs).values({ userId: user.id, query }).returning();
  await inngest.send(crawlRequested.create({ jobId: job.id, userId: user.id, query, credit }, { id: `crawl-${job.id}` }));
  await publish(user.id, { type: "crawl.progress", jobId: job.id, status: "queued", message: `Queued ${query}`, companyId: null });
  return { jobId: job.id };
});
