import "server-only";
import { z } from "zod";
import { HttpError } from "@/lib/api";
import { assertRoomForCompany, commit, spend } from "@/server/modules/billing/billing.service";
import { publish } from "@/server/realtime/publish";
import { rateLimit } from "@/server/cache/rate-limit";
import { inngest } from "@/server/inngest/client";
import { crawlRequested, webSearchRequested } from "@/server/inngest/events";
import { createRun, findRun, markRunDone, markRunRunning } from "@/server/modules/runs/runs.repository";
import { createCrawlJob, findCompany, findCompanyDetailForUser, listCrawlJobs, saveContacts } from "./companies.repository";
import { webContactsToRows, webLookup, webSearchEnabled, type WebContact } from "./web-lookup";

export type CompanyDetail = NonNullable<Awaited<ReturnType<typeof findCompanyDetailForUser>>>;
export type JobRow = Awaited<ReturnType<typeof listCrawlJobs>>[number];

/** Start a company search: take 1 credit, create the job, and crawl in the background. */
export async function requestCompanySearch(userId: string, query: string) {
  await rateLimit(`search-min:${userId}`, 10, 60, "company searches a minute");
  await rateLimit(`search:${userId}`, 40, 3600, "company searches an hour");
  await assertRoomForCompany(userId);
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

// ---- Web search for more contacts (runs in the background) ----

const webSearchRunInput = z.object({ companyId: z.string() });

/** Take 1 company search and start a web search for this company's contacts. */
export async function requestWebSearch(userId: string, companyId: string) {
  if (!webSearchEnabled()) throw new HttpError(503, "Web search needs an OpenAI key on the server. Use the Google searches instead.", "web_search_off");
  if (!(await findCompany(companyId))) throw new HttpError(404, "That company isn't in your list.");
  await rateLimit(`web:${userId}`, 15, 3600, "web searches an hour");
  const credit = await spend(userId, "site");
  const run = await createRun(userId, "web_search", { companyId }, credit);
  await inngest.send(webSearchRequested.create({ runId: run.id, userId }, { id: `web-${run.id}` }));
  return { runId: run.id, status: run.status };
}

/** Background step 1: search the web. Returns the contacts found, or null if the run is already finished. */
export async function runWebSearch(userId: string, runId: string) {
  const run = await findRun(userId, runId);
  if (!run || run.status === "done" || run.status === "failed") return null;
  await markRunRunning(userId, runId);
  const { companyId } = webSearchRunInput.parse(run.input);
  const company = await findCompany(companyId);
  if (!company) throw new Error("Company no longer exists.");
  const found = await webLookup(company.name, company.domain);
  return found.contacts;
}

/** Background step 2: save the contacts and finish the run. Safe to repeat: contacts are upserted. */
export async function saveWebSearch(userId: string, runId: string, found: WebContact[]) {
  const run = await findRun(userId, runId);
  if (!run || run.status === "done") return;
  const { companyId } = webSearchRunInput.parse(run.input);
  const rows = webContactsToRows(found);
  await saveContacts(companyId, rows);
  await publish(userId, {
    type: "contacts.found",
    companyId,
    phones: rows.filter((r) => r.kind === "phone").length,
    emails: rows.filter((r) => r.kind === "email").length,
  });
  // Same shape the web-search endpoint returned before it moved to the background.
  await markRunDone(userId, runId, { found: rows.length });
  await commit(userId, run.creditKey);
}
