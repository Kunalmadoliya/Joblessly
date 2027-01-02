import "server-only";
import { z } from "zod";
import { HttpError } from "@/lib/api";
import { assertRoomForCompany, commit, spend } from "@/server/modules/billing/billing.service";
import { publish } from "@/server/realtime/publish";
import { rateLimit } from "@/server/cache/rate-limit";
import { inngest } from "@/server/inngest/client";
import { crawlRequested, webSearchRequested } from "@/server/inngest/events";
import { createRun, findRun, markRunDone, markRunRunning } from "@/server/modules/runs/runs.repository";
import { createCrawlJob, findCompany, findCompanyDetailForUser, listCrawlJobs, listMyCompanies, saveContacts, type MyCompaniesFilter } from "./companies.repository";
import { webContactsToRows, webLookup, webSearchEnabled, type WebContact } from "./web-lookup";

export type CompanyDetail = NonNullable<Awaited<ReturnType<typeof findCompanyDetailForUser>>>;
export type JobRow = Awaited<ReturnType<typeof listCrawlJobs>>[number];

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

export type MyCompanies = Awaited<ReturnType<typeof listMyCompanies>>;
export const getMyCompanies = (userId: string, filter: MyCompaniesFilter): Promise<MyCompanies> => listMyCompanies(userId, filter);

export const listRecentSearches = (userId: string) => listCrawlJobs(userId);

const webSearchRunInput = z.object({ companyId: z.string() });

export async function requestWebSearch(userId: string, companyId: string) {
  if (!webSearchEnabled()) throw new HttpError(503, "Web search needs an OpenAI key on the server. Use the Google searches instead.", "web_search_off");
  if (!(await findCompany(companyId))) throw new HttpError(404, "That company isn't in your list.");
  await rateLimit(`web:${userId}`, 15, 3600, "web searches an hour");
  const credit = await spend(userId, "site");
  const run = await createRun(userId, "web_search", { companyId }, credit);
  await inngest.send(webSearchRequested.create({ runId: run.id, userId }, { id: `web-${run.id}` }));
  return { runId: run.id, status: run.status };
}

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
  await markRunDone(userId, runId, { found: rows.length });
  await commit(userId, run.creditKey);
}
