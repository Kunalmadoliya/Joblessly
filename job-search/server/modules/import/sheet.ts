import { Readable } from "node:stream";
import ExcelJS from "exceljs";
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { importRow, type ImportRow } from "@/lib/validators";
import { normalizeDomain } from "@/server/modules/companies/crawler/domain";

// Reads an uploaded .xlsx or .csv into rows ready to import. No database: unit tested.

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024;

/** The file can't be imported at all (no sheet, no Company column, unreadable). Safe to show. */
export class SheetError extends Error {}

export type PlannedRow = {
  /** Row number in the sheet, for messages. */
  row: number;
  company: string;
  /** Website domain, from the Domain column or a work email. Null: look the company up by name. */
  domain: string | null;
  email: string | null;
  /** Valid phone in E.164 form, or null. */
  phone: string | null;
  notes: string | null;
  /** False when an earlier row in the file already asks to crawl the same company. */
  crawl: boolean;
};
export type Skipped = { row: number; reason: string };
export type ReadSheetResult = { rows: PlannedRow[]; skipped: Skipped[] };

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

async function loadSheet(bytes: Uint8Array, fileName: string) {
  const wb = new ExcelJS.Workbook();
  try {
    if (/\.csv$/i.test(fileName)) await wb.csv.read(Readable.from(Buffer.from(bytes)));
    else await wb.xlsx.load(Buffer.from(bytes) as unknown as ArrayBuffer);
  } catch {
    throw new SheetError("Couldn't read that file. Save it again as .xlsx or .csv and retry.");
  }
  const sheet = wb.worksheets[0];
  if (!sheet) throw new SheetError("The file has no sheets.");
  return sheet;
}

/** Read up to `maxRows` data rows. Rows past the limit are reported, not read. */
export async function readSheet(bytes: Uint8Array, fileName: string, maxRows: number): Promise<ReadSheetResult> {
  const sheet = await loadSheet(bytes, fileName);

  const columns = new Map<number, keyof ImportRow>();
  sheet.getRow(1).eachCell((cell, col) => {
    const h = cellText(cell.value).trim();
    for (const [field, re] of Object.entries(HEADERS) as [keyof ImportRow, RegExp][]) if (re.test(h)) columns.set(col, field);
  });
  if (![...columns.values()].includes("company")) throw new SheetError('Add a "Company" column header in the first row.');

  const rows: PlannedRow[] = [];
  const skipped: Skipped[] = [];
  const seen = new Set<string>();
  const last = Math.min(sheet.rowCount, maxRows + 1);
  for (let r = 2; r <= last; r++) {
    const raw: Record<string, string> = {};
    sheet.getRow(r).eachCell((cell, col) => {
      const f = columns.get(col);
      if (f) raw[f] = cellText(cell.value).trim();
    });
    if (!Object.values(raw).some(Boolean)) continue;
    const parsed = importRow.safeParse(raw);
    if (!parsed.success) {
      skipped.push({ row: r, reason: parsed.error.issues[0]?.message ?? "Invalid row" });
      continue;
    }
    const v = parsed.data;
    const emailDomain = v.email?.split("@")[1];
    const domain = normalizeDomain(v.domain ?? "") ?? (emailDomain && !FREE_MAIL.test(emailDomain) ? emailDomain.toLowerCase() : null);
    const phone = v.phone ? parsePhoneNumberFromString(v.phone, "IN") : undefined;
    const key = domain ?? `name:${v.company.toLowerCase()}`;
    rows.push({
      row: r,
      company: v.company,
      domain,
      email: v.email ? v.email.toLowerCase() : null,
      phone: phone?.isValid() ? phone.number : null,
      notes: v.notes || null,
      crawl: !seen.has(key),
    });
    seen.add(key);
  }
  if (sheet.rowCount > maxRows + 1) {
    skipped.push({ row: maxRows + 2, reason: `Your plan imports ${maxRows} rows at a time. Upload the rest next, or recharge for bigger uploads.` });
  }
  return { rows, skipped };
}
