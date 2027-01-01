import { isKnownSite } from "@/lib/job-sites";

export const JOB_BOARDS = /(^|\.)(naukri|linkedin|indeed|indeedemail|foundit|monster|monsterindia|instahyre|cutshort|wellfound|glassdoor|internshala|hirist|iimjobs|apna)\.(com|in|co)$/;

const ATS_DOMAINS = [
  "greenhouse.io",
  "greenhouse-mail.io",
  "lever.co",
  "myworkday.com",
  "myworkdayjobs.com",
  "workday.com",
  "workable.com",
  "workablemail.com",
  "ashbyhq.com",
  "smartrecruiters.com",
  "icims.com",
  "jobvite.com",
  "taleo.net",
  "successfactors.com",
  "successfactors.eu",
  "sapsf.com",
  "bamboohr.com",
  "recruitee.com",
  "zohorecruit.com",
  "zohorecruit.in",
  "keka.com",
  "darwinbox.in",
  "darwinbox.com",
  "freshteam.com",
  "breezy.hr",
  "jazzhr.com",
  "applytojob.com",
  "teamtailor.com",
  "teamtailor-mail.com",
  "personio.de",
  "personio.com",
  "rippling.com",
  "pinpointhq.com",
  "recruitcrm.io",
  "manatal.com",
  "ceipal.com",
  "avature.net",
  "eightfold.ai",
  "phenompeople.com",
  "hirepro.in",
  "hackerrank.com",
  "hackerearth.com",
  "mettl.com",
  "codility.com",
  "codesignal.com",
  "testgorilla.com",
  "imocha.io",
];

const JOB_WORDS =
  /\b(appl(?:y|ied|ying|ications?|icants?)|candida(?:tes?|ture|cy)|interview(?:s|ing)?|assessments?|aptitude|coding (?:test|round|challenge)|test link|online test|assignment|shortlist(?:ed)?|offer letter|job offer|offer of employment|onboarding|joining date|date of joining|regret to inform|unfortunately|not (?:be )?moving forward|other candidates|positions?|vacanc(?:y|ies)|openings?|hiring|recruit(?:er|ers|ment|ing)?|talent acquisition|human resources|hr|resumes?|cv|jobs?|careers?|roles?|opportunit(?:y|ies)|your profile|next round|selection process)\b/i;

const matchesDomain = (domain: string, list: readonly string[]) => {
  const d = domain.toLowerCase();
  return list.some((s) => d === s || d.endsWith(`.${s}`));
};

export const isJobBoard = (domain: string) => JOB_BOARDS.test(domain.toLowerCase()) || isKnownSite(domain);

export const isAtsSender = (domain: string) => matchesDomain(domain, ATS_DOMAINS);

export const looksJobRelated = (subject: string, snippet: string) => JOB_WORDS.test(`${subject}\n${snippet}`);

export function isBulk(m: { headers: Record<string, string>; labelIds: string[] }) {
  if (m.headers["list-unsubscribe"] || m.headers["list-id"]) return true;
  if (/bulk|list/i.test(m.headers["precedence"] ?? "")) return true;
  return m.labelIds.includes("CATEGORY_PROMOTIONS") || m.labelIds.includes("CATEGORY_SOCIAL") || m.labelIds.includes("CATEGORY_FORUMS");
}

export const REPLY_MIN_CONFIDENCE = 0.7;

export function aiReplyAccepted(confidence: number, signals: { companyId: string | null; ats: boolean }) {
  if (signals.companyId) return true;
  return confidence >= (signals.ats ? 0.5 : 0.8);
}
