import "server-only";
import { Readable } from "node:stream";
import ExcelJS from "exceljs";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { normalizeDomain } from "@/server/modules/companies/crawler/domain";
import { db } from "./db";
import { eq } from "drizzle-orm";
import { companies, contacts, crawlJobs, pipelineEntries } from "./db/schema";
import { reserve } from "@/server/modules/billing/billing.service";
import { ensureEntry } from "@/server/modules/pipeline/pipeline.service";
import { inngest } from "@/server/inngest/client";
import { crawlRequested } from "@/server/inngest/events";
import { importRow, type ImportRow } from "./validators";

export const MAX_ROWS = 500;
export const MAX_BYTES = 2 * 1024 * 1024;

const HEADERS: Record<keyof ImportRow, RegExp> = {
  company: /^(company|company name|organisation|organization|name|employer)$/i,
  domain: /^(domain|website|site|url|web)$/i,
  phone: /^(phone|mobile|contact|contact number|phone number|tel)$/i,
  email: /^(email|e-mail|mail|email id|email address)$/i,
  notes: /^(notes?|comments?|remarks?)$/i,
};
const FREE_MAIL = /^(gmail|yahoo|outlook|hotmail|rediffmail|icloud|proton|live)\./i;

function cellText(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (typeof v === "object") {
    if ("text" in v && typeof v.text === "string") return v.text;
    if ("hyperlink" in v && typeof v.hyperlink === "string") return v.hyperlink.replace(/^mailto:/, "");
    if ("result" in v) return String(v.result ?? "");
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
  }
  return String(v);
}

export type ImportReport = { added: number; queued: number; skipped: { row: number; reason: string }[] };

export async function importSheet(userId: string, file: File, maxRows = MAX_ROWS): Promise<ImportReport> {
  const buf = Buffer.from(await file.arrayBuffer());
  const wb = new ExcelJS.Workbook();
  if (/\.csv$/i.test(file.name)) await wb.csv.read(Readable.from(buf));
  else await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const sheet = wb.worksheets[0];
  if (!sheet) throw new Error("The file has no sheets.");

  const map = new Map<number, keyof ImportRow>();
  sheet.getRow(1).eachCell((cell, col) => {
    const h = cellText(cell.value).trim();
    for (const [field, re] of Object.entries(HEADERS) as [keyof ImportRow, RegExp][]) if (re.test(h)) map.set(col, field);
  });
  if (![...map.values()].includes("company")) throw new Error('Add a "Company" column header in the first row.');

  const report: ImportReport = { added: 0, queued: 0, skipped: [] };
  const last = Math.min(sheet.rowCount, maxRows + 1);
  const noCredit = "No company searches left. Recharge to import more.";
  for (let r = 2; r <= last; r++) {
    const raw: Record<string, string> = {};
    sheet.getRow(r).eachCell((cell, col) => {
      const f = map.get(col);
      if (f) raw[f] = cellText(cell.value).trim();
    });
    if (!Object.values(raw).some(Boolean)) continue;
    const parsed = importRow.safeParse(raw);
    if (!parsed.success) {
      report.skipped.push({ row: r, reason: parsed.error.issues[0]?.message ?? "Invalid row" });
      continue;
    }
    const row = parsed.data;
    const emailDomain = row.email?.split("@")[1];
    const domain = normalizeDomain(row.domain ?? "") ?? (emailDomain && !FREE_MAIL.test(emailDomain) ? emailDomain : null);

    if (!domain) {
      const credit = await reserve(userId, "site");
      if (!credit) {
        report.skipped.push({ row: r, reason: noCredit });
        continue;
      }
      const [job] = await db.insert(crawlJobs).values({ userId, query: row.company }).returning({ id: crawlJobs.id });
      await inngest.send(crawlRequested.create({ jobId: job.id, userId, query: row.company, credit }, { id: `crawl-${job.id}` }));
      report.queued++;
      continue;
    }

    const [company] = await db
      .insert(companies)
      .values({ domain, name: row.company })
      .onConflictDoUpdate({ target: companies.domain, set: { updatedAt: new Date() } })
      .returning();
    const contactRows: (typeof contacts.$inferInsert)[] = [];
    if (row.email) contactRows.push({ companyId: company.id, kind: "email", value: row.email.toLowerCase(), source: "import", confidence: 80, verified: false });
    const phone = row.phone ? parsePhoneNumberFromString(row.phone, "IN") : undefined;
    if (phone?.isValid()) contactRows.push({ companyId: company.id, kind: "phone", value: phone.number, source: "import", confidence: 80, verified: true });
    const inserted = contactRows.length
      ? await db.insert(contacts).values(contactRows).onConflictDoNothing().returning({ id: contacts.id })
      : [];
    const entryId = await ensureEntry(userId, company.id, inserted[0]?.id);
    if (row.notes) await db.update(pipelineEntries).set({ notes: row.notes }).where(eq(pipelineEntries.id, entryId));
    report.added++;

    if (company.crawlStatus !== "done") {
      const credit = await reserve(userId, "site");
      if (!credit) {
        report.skipped.push({ row: r, reason: "Added without reading its website: no company searches left." });
        continue;
      }
      const [job] = await db.insert(crawlJobs).values({ userId, query: row.company }).returning({ id: crawlJobs.id });
      await inngest.send(crawlRequested.create({ jobId: job.id, userId, query: row.company, domain, credit }, { id: `crawl-${job.id}` }));
      report.queued++;
    }
  }
  if (sheet.rowCount > maxRows + 1) report.skipped.push({ row: maxRows + 2, reason: `Your plan imports ${maxRows} rows at a time. Upload the rest next, or recharge for bigger uploads.` });
  return report;
}
