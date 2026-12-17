import "server-only";
import { HttpError } from "@/lib/api";
import { refund } from "@/lib/billing/quota";
import { spend } from "@/lib/billing/spend";
import { publish } from "@/lib/queue/events";
import { rateLimit } from "@/lib/ratelimit";
import { inngest } from "@/server/inngest/client";
import { crawlRequested } from "@/server/inngest/events";
import { createCrawlJob, findCompanyDetailForUser, listCrawlJobs, saveContacts } from "./companies.repository";
import { webContactsToRows, webLookup, webSearchEnabled } from "./web-lookup";

export type CompanyDetail = NonNullable<Awaited<ReturnType<typeof findCompanyDetailForUser>>>;
export type JobRow = Awaited<ReturnType<typeof listCrawlJobs>>[number];

/** Start a company search: take 1 credit, create the job, and crawl in the background. */
export async function requestCompanySearch(userId: string, query: string) {
  await rateLimit(`search:${userId}`, 40, 3600, "company searches an hour");
  const credit = await spend(userId, "site");
  const jobId = await createCrawlJob(userId, query);
  await inngest.send(crawlRequested.create({ jobId, userId, query, credit }, { id: `crawl-${jobId}` }));
  await publish(userId, { type: "crawl.progress", jobId, status: "queued", message: `Queued ${query}`, companyId: null });
  return { jobId };
}

export async function getCompanyDetail(userId: string, companyId: string): Promise<CompanyDetail> {
  const detail = await findCompanyDetailForUser(userId, companyId);
  if (!detail) throw new HttpError(404, "That company isn't in your list.");
  return detail;
}

export const listRecentSearches = (userId: string) => listCrawlJobs(userId);

/** Search the web for more contacts for one company. Takes 1 AI credit, refunded if the search fails. */
export async function searchWebForContacts(userId: string, companyId: string) {
  if (!webSearchEnabled()) throw new HttpError(503, "Web search needs an OpenAI key on the server. Use the Google searches instead.", "web_search_off");
  const { company } = await getCompanyDetail(userId, companyId);
  await rateLimit(`web:${userId}`, 15, 3600, "web searches an hour");

  const credit = await spend(userId, "ai");
  const found = await webLookup(company.name, company.domain).catch(async (err) => {
    await refund(userId, credit);
    throw err;
  });
  const rows = webContactsToRows(found.contacts);
  await saveContacts(companyId, rows);
  await publish(userId, {
    type: "contacts.found",
    companyId,
    phones: rows.filter((r) => r.kind === "phone").length,
    emails: rows.filter((r) => r.kind === "email").length,
  });
  return { found: rows.length };
}
