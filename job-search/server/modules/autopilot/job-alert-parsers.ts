import * as cheerio from "cheerio";
import type { AlertPortal, JobPortal } from "@/lib/db/schema";

export const PORTAL_SENDERS: Record<JobPortal, readonly string[]> = {
  linkedin: ["linkedin.com"],
  naukri: ["naukri.com"],
  indeed: ["indeed.com", "indeedemail.com"],
  foundit: ["foundit.in", "monsterindia.com"],
  internshala: ["internshala.com"],
};

export const PORTAL_NAMES: Record<JobPortal, string> = {
  linkedin: "LinkedIn",
  naukri: "Naukri",
  indeed: "Indeed",
  foundit: "Foundit",
  internshala: "Internshala",
};

export function portalForSender(fromDomain: string, picked: readonly JobPortal[]): JobPortal | null {
  const d = fromDomain.toLowerCase();
  for (const p of picked) {
    if (PORTAL_SENDERS[p]?.some((s) => d === s || d.endsWith(`.${s}`))) return p;
  }
  return null;
}

export type ExtractedJob = {
  role: string;
  company: string;
  location: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryPeriod: "year" | "month" | null;
  experienceMin: number | null;
  experienceMax: number | null;
  jobUrl: string | null;
};

const JOB_LINK: Record<JobPortal, RegExp> = {
  linkedin: /linkedin\.com\/(comm\/)?jobs\/view\//i,
  naukri: /naukri\.com\/(job-listings-|.*jobid=|.*\/job\/)/i,
  indeed: /indeed\.(com|co\.in)\/(rc\/clk|viewjob|pagead\/clk|.*[?&]jk=)/i,
  foundit: /(foundit\.in|monsterindia\.com)\/(job|seeker\/job)/i,
  internshala: /internshala\.com\/(internship|job)s?\/detail/i,
};

const GENERIC_LINK_TEXT = /^(apply( now)?|easy apply|easily apply|view( job| details)?|see (job|more)|know more|details|quick apply|apply on company site)$/i;
const SPLIT = /\s+[·•|]\s+/;
const LOCATION_HINT = /(remote|hybrid|on-?site|work from home|wfh|india|bengaluru|bangalore|mumbai|delhi|ncr|gurgaon|gurugram|noida|pune|hyderabad|chennai|kolkata|ahmedabad|jaipur|indore|kochi|chandigarh|,)/i;
const NOISE_LINE = /(apply|easy apply|actively recruiting|promoted|be an early applicant|posted|ago|applicants?|new$|^\d+ (more|new) jobs?|stipend|salary|ctc|lpa|lacs|yrs|years|experience|₹|inr|rs\.?)/i;

const isJunkLine = (l: string) => BLOCK_JUNK.test(l) || l.length > 120 || /https?:\/\/|@/.test(l);

function blockText(html: string): string[] {
  const withBreaks = html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|td|tr|li|h\d|table|a|span|strong|b)>/gi, "\n");
  const text = cheerio.load(withBreaks).text();
  return text
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
}

const toNumber = (s: string) => Number(s.replace(/,/g, ""));

export function parseSalary(text: string): Pick<ExtractedJob, "salaryMin" | "salaryMax" | "salaryPeriod"> {
  const none = { salaryMin: null, salaryMax: null, salaryPeriod: null };
  const lakh = text.match(/(\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(\d+(?:\.\d+)?)\s*(?:lpa|lakhs?|lacs?)/i) ?? text.match(/(\d+(?:\.\d+)?)()\s*(?:lpa|lakhs?|lacs?)/i);
  if (lakh) {
    const min = Math.round(Number(lakh[1]) * 100_000);
    const max = lakh[2] ? Math.round(Number(lakh[2]) * 100_000) : min;
    return { salaryMin: min, salaryMax: max, salaryPeriod: "year" };
  }
  const money = text.match(/(?:₹|rs\.?|inr)\s*([\d,]{4,})(?:\s*(?:-|to|–)\s*(?:₹|rs\.?|inr)?\s*([\d,]{4,}))?\s*(?:\/|per\s*)?\s*(month|mo|year|yr|annum|pa)?/i);
  if (money) {
    const min = toNumber(money[1]);
    const max = money[2] ? toNumber(money[2]) : min;
    const unit = money[3]?.toLowerCase();
    const period = unit && /^(month|mo)$/.test(unit) ? "month" : unit ? "year" : min < 200_000 ? "month" : "year";
    return { salaryMin: min, salaryMax: max, salaryPeriod: period };
  }
  return none;
}

export function parseExperience(text: string): Pick<ExtractedJob, "experienceMin" | "experienceMax"> {
  const range = text.match(/(\d{1,2})\s*(?:-|to|–)\s*(\d{1,2})\s*(?:yrs?|years?)/i);
  if (range) return { experienceMin: Number(range[1]), experienceMax: Number(range[2]) };
  const plus = text.match(/(\d{1,2})\s*\+?\s*(?:yrs?|years?)/i);
  if (plus) return { experienceMin: Number(plus[1]), experienceMax: null };
  if (/\bfresher|0 years|no experience\b/i.test(text)) return { experienceMin: 0, experienceMax: 0 };
  return { experienceMin: null, experienceMax: null };
}

function jobKey(href: string): string {
  try {
    const u = new URL(href);
    const jk = u.searchParams.get("jk");
    return jk ? `jk:${jk}` : `${u.hostname}${u.pathname}`;
  } catch {
    return href;
  }
}

function cleanUrl(href: string): string | null {
  try {
    const u = new URL(href);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    for (const k of [...u.searchParams.keys()]) if (/^(utm_|trk|refid|tracking|mid|eid|otpToken|lipi|midToken|midSig)/i.test(k)) u.searchParams.delete(k);
    return u.toString().slice(0, 500);
  } catch {
    return null;
  }
}

export function parseJobAlert(portal: JobPortal, html: string): ExtractedJob[] {
  const $ = cheerio.load(html);
  const pattern = JOB_LINK[portal];
  const jobs = new Map<string, ExtractedJob>();

  $("a[href]").each((_, a) => {
    const href = $(a).attr("href") ?? "";
    if (!pattern.test(href)) return;
    const url = cleanUrl(href);
    const key = jobKey(href);
    if (jobs.has(key)) return;

    let card = $(a);
    for (let el = $(a).parent(), i = 0; el.length && i < 8; el = el.parent(), i++) {
      const links = new Set(
        el
          .find("a[href]")
          .toArray()
          .map((x) => $(x).attr("href") ?? "")
          .filter((h) => pattern.test(h))
          .map(jobKey),
      );
      if (links.size > 1 || el.text().length > 700) break;
      card = el;
    }

    const lines = blockText($.html(card) ?? "");
    const linkText = $(a).text().replace(/\s+/g, " ").trim();
    const role = linkText && !GENERIC_LINK_TEXT.test(linkText) && linkText.length <= 120 ? linkText : (lines.find((l) => !GENERIC_LINK_TEXT.test(l)) ?? "");
    if (!role || role.length < 2) return;

    const rest = lines.slice(lines.indexOf(role) + 1).filter((l) => !GENERIC_LINK_TEXT.test(l) && l !== role);
    let company = "";
    let location = "";
    for (const line of rest) {
      const parts = line.split(SPLIT).map((p) => p.trim()).filter(Boolean);
      for (const p of parts) {
        if (!company && !NOISE_LINE.test(p) && !LOCATION_HINT.test(p)) company = p;
        else if (!location && LOCATION_HINT.test(p) && !NOISE_LINE.test(p)) location = p;
      }
      if (company && location) break;
    }
    if (!company) return;
    const all = lines.join(" \n ");
    jobs.set(key, {
      role: role.slice(0, 160),
      company: company.slice(0, 160),
      location: location.slice(0, 160),
      ...parseSalary(all),
      ...parseExperience(all),
      jobUrl: url,
    });
  });

  return [...jobs.values()].slice(0, 30);
}

const APPLY_BUTTON = /^(apply( now)?|quick apply|easy apply|easily apply)$/i;
const BLOCK_JUNK = /\?$|→|^view all|^hi\b|^hello\b|^get the app|^top jobs|^jobs? (for you|matching)|^unsubscribe/i;

export function countApplyButtons(html: string): number {
  const $ = cheerio.load(html);
  $("script, style, head").remove();
  return blockText($.html() ?? "").filter((l) => APPLY_BUTTON.test(l)).length;
}

export function parseAlertBlocks(html: string): ExtractedJob[] {
  const $ = cheerio.load(html);
  $("script, style, head").remove();
  const buttonLinks = $("a[href]")
    .toArray()
    .filter((a) => APPLY_BUTTON.test($(a).text().replace(/\s+/g, " ").trim()))
    .map((a) => cleanUrl($(a).attr("href") ?? ""));
  const lines = blockText($.html() ?? "");
  const jobs: ExtractedJob[] = [];
  let from = 0;
  let button = 0;
  lines.forEach((line, i) => {
    if (!APPLY_BUTTON.test(line)) return;
    const block = lines.slice(from, i);
    from = i + 1;
    const jobUrl = buttonLinks[button++] ?? null;
    const last3 = block.slice(-3);
    if (last3.length < 2) return;
    let role: string;
    let company: string;
    let location = "";
    if (last3.length === 3 && !last3.some(isJunkLine)) {
      [role, company, location] = last3;
    } else {
      const two = last3.slice(-2);
      if (two.some(isJunkLine)) return;
      [role, company] = two;
    }
    if (!role || !company || role.length > 160 || company.length > 160) return;
    const text = block.slice(-4).join(" \n ");
    jobs.push({ role, company, location: location.slice(0, 160), ...parseSalary(text), ...parseExperience(text), jobUrl });
  });
  const seen = new Set<string>();
  return jobs
    .filter((j) => {
      const key = `${j.role.toLowerCase()}|${j.company.toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 30);
}

export function parseAlertEmail(portal: AlertPortal, html: string): { jobs: ExtractedJob[]; expected: number } {
  const byLinks = portal === "other" ? [] : parseJobAlert(portal, html);
  const byBlocks = parseAlertBlocks(html);
  return { jobs: byBlocks.length > byLinks.length ? byBlocks : byLinks, expected: countApplyButtons(html) };
}

export function alertText(html: string): string {
  const $ = cheerio.load(html);
  $("script, style, head").remove();
  $("a[href]").each((_, a) => {
    const href = $(a).attr("href") ?? "";
    if (/^https?:/i.test(href)) $(a).append(` (${href.slice(0, 200)})`);
  });
  return blockText($.html() ?? "").join("\n").slice(0, 8000);
}
