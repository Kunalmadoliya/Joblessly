import "server-only";
import { HttpError } from "@/lib/api";
import { rateLimit } from "@/server/cache/rate-limit";
import { inngest } from "@/server/inngest/client";
import { crawlRequested, importRequested } from "@/server/inngest/events";
import { refund, reserve, savedCompaniesRoom, usage } from "@/server/modules/billing/billing.service";
import { upsertCompanyByDomain } from "@/server/modules/companies/companies.repository";
import { ensureEntry } from "@/server/modules/pipeline/pipeline.service";
import { createRun, findRun, markRunDone, markRunRunning } from "@/server/modules/runs/runs.repository";
import { addImportedContacts, createCrawlJobOnce, findCrawlJobByKey, setEntryNotes } from "./import.repository";
import { MAX_IMPORT_BYTES, readSheet, SheetError, type PlannedRow, type Skipped } from "./sheet";

export type ImportReport = { added: number; queued: number; skipped: Skipped[] };
type ImportInput = { rows: PlannedRow[]; skipped: Skipped[] };

/** Rows per Inngest step. A step that fails is retried on its own; rows are safe to repeat. */
export const IMPORT_CHUNK = 50;

const NO_CREDIT = "No company searches left. Recharge to import more.";
const LIST_FULL = "Not added: your list is full for your plan. Remove some companies or pick a bigger plan.";
const NO_CREDIT_ADDED = "Added without reading its website: no company searches left.";

// ---- API: the browser uploads a file ----------------------------------------

/** Read the file now (so a bad file fails at once), then import its rows in the background. */
export async function requestImport(userId: string, file: unknown) {
  await rateLimit(`import:${userId}`, 10, 3600, "imports an hour");
  if (!(file instanceof File)) throw new HttpError(400, "Choose an .xlsx or .csv file.");
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw new HttpError(400, "Only .xlsx and .csv files can be imported.");
  if (file.size > MAX_IMPORT_BYTES) throw new HttpError(413, "The file is over 2 MB. Split it into smaller files.");

  const { importRows } = await usage(userId);
  let sheet: Awaited<ReturnType<typeof readSheet>>;
  try {
    sheet = await readSheet(new Uint8Array(await file.arrayBuffer()), file.name, importRows);
  } catch (err) {
    if (err instanceof SheetError) throw new HttpError(400, err.message, "bad_sheet");
    throw err;
  }

  const input: ImportInput = { rows: sheet.rows, skipped: sheet.skipped };
  const run = await createRun(userId, "import", input, null);
  await inngest.send(importRequested.create({ runId: run.id, userId }, { id: `import-${run.id}` }));
  return { runId: run.id };
}

// ---- Background (the import-sheet Inngest function) ---------------------------

async function loadInput(userId: string, runId: string) {
  const run = await findRun(userId, runId);
  if (!run || run.kind !== "import") return null;
  return run.input as ImportInput;
}

/** How many chunks the run has. Also marks it running. */
export async function startImport(userId: string, runId: string) {
  const input = await loadInput(userId, runId);
  if (!input) return 0;
  await markRunRunning(userId, runId);
  return Math.ceil(input.rows.length / IMPORT_CHUNK);
}

/** Import one chunk of rows. Safe to run again: entries, contacts and crawls are never doubled. */
export async function importChunk(userId: string, runId: string, chunk: number): Promise<ImportReport> {
  const input = await loadInput(userId, runId);
  const report: ImportReport = { added: 0, queued: 0, skipped: [] };
  if (!input) return report;

  for (const row of input.rows.slice(chunk * IMPORT_CHUNK, (chunk + 1) * IMPORT_CHUNK)) {
    if (!row.domain) {
      // No website known: look the company up by name (a crawl), unless the file already asked to.
      if (!row.crawl) continue;
      if ((await savedCompaniesRoom(userId)) === 0) {
        report.skipped.push({ row: row.row, reason: LIST_FULL });
        continue;
      }
      const queued = await queueCrawlOnce(userId, runId, row, null);
      if (queued) report.queued++;
      else report.skipped.push({ row: row.row, reason: NO_CREDIT });
      continue;
    }

    const company = await upsertCompanyByDomain(row.domain, row.company);
    // A company already on the list always fits, so a retried chunk never skips rows it added.
    if ((await savedCompaniesRoom(userId, company.id)) === 0) {
      report.skipped.push({ row: row.row, reason: LIST_FULL });
      continue;
    }
    const contactIds = await addImportedContacts(company.id, row.email, row.phone);
    const entryId = await ensureEntry(userId, company.id, contactIds[0]);
    if (row.notes) await setEntryNotes(userId, entryId, row.notes);
    report.added++;

    // Read the website unless it's already read, already being read, or an earlier row asked for it.
    if (!row.crawl || company.crawlStatus === "done" || company.crawlStatus === "crawling") continue;
    if (await queueCrawlOnce(userId, runId, row, row.domain)) report.queued++;
    else report.skipped.push({ row: row.row, reason: NO_CREDIT_ADDED });
  }
  return report;
}

/**
 * Queue one crawl for this row, at most once even if the step runs again.
 * Returns false only when the user has no company searches left.
 */
async function queueCrawlOnce(userId: string, runId: string, row: PlannedRow, domain: string | null) {
  const key = `import:${runId}:${row.row}`;
  let job = await findCrawlJobByKey(userId, key);
  if (!job) {
    const credit = await reserve(userId, "site");
    if (!credit) return false;
    // If another attempt created the job first, give this credit back and use theirs.
    if (!(await createCrawlJobOnce(userId, row.company, key, credit))) await refund(userId, credit);
    job = await findCrawlJobByKey(userId, key);
    if (!job) return true;
  }
  // Sending again is harmless: the event id makes Inngest drop a repeat.
  await inngest.send(
    crawlRequested.create(
      { jobId: job.id, userId, query: row.company, ...(domain ? { domain } : {}), ...(job.creditKey ? { credit: job.creditKey } : {}) },
      { id: `crawl-${job.id}` },
    ),
  );
  return true;
}

/** Combine the chunk reports with what the file reader skipped, and finish the run. */
export async function finishImport(userId: string, runId: string, parts: ImportReport[]) {
  const input = await loadInput(userId, runId);
  const report: ImportReport = { added: 0, queued: 0, skipped: [...(input?.skipped ?? [])] };
  for (const p of parts) {
    report.added += p.added;
    report.queued += p.queued;
    report.skipped.push(...p.skipped);
  }
  report.skipped.sort((a, b) => a.row - b.row);
  await markRunDone(userId, runId, report);
  return { added: report.added, queued: report.queued, skipped: report.skipped.length };
}
