/** Job sites whose alert emails are read without anyone adding them. Domains are the ones they send from. */
export const JOB_SITES: readonly { name: string; domains: readonly string[] }[] = [
  { name: "LinkedIn", domains: ["linkedin.com"] },
  { name: "Naukri", domains: ["naukri.com"] },
  { name: "Indeed", domains: ["indeed.com", "indeedemail.com", "indeedmail.com"] },
  { name: "Foundit", domains: ["foundit.in", "monsterindia.com"] },
  { name: "Internshala", domains: ["internshala.com"] },
  { name: "Unstop", domains: ["unstop.com", "unstop.news"] },
  { name: "JobsLooker", domains: ["jobslooker.com"] },
  { name: "Glassdoor", domains: ["glassdoor.com", "glassdoor.co.in"] },
  { name: "Instahyre", domains: ["instahyre.com"] },
  { name: "Cutshort", domains: ["cutshort.io"] },
  { name: "Wellfound", domains: ["wellfound.com"] },
  { name: "Hirist", domains: ["hirist.com", "hirist.tech"] },
  { name: "iimjobs", domains: ["iimjobs.com"] },
  { name: "Apna", domains: ["apna.co"] },
  { name: "Shine", domains: ["shine.com"] },
  { name: "TimesJobs", domains: ["timesjobs.com"] },
  { name: "Freshersworld", domains: ["freshersworld.com"] },
  { name: "WorkIndia", domains: ["workindia.in"] },
  { name: "Jobaaj", domains: ["jobaaj.com"] },
  { name: "Jooble", domains: ["jooble.org"] },
  { name: "Adzuna", domains: ["adzuna.in", "adzuna.com"] },
  { name: "ZipRecruiter", domains: ["ziprecruiter.com", "ziprecruiter.in"] },
  { name: "Monster", domains: ["monster.com"] },
];

export const KNOWN_SITE_DOMAINS = JOB_SITES.flatMap((s) => s.domains);

/** True for the domain itself and anything in front of it: jobs.naukri.com is naukri.com. */
export const sameSite = (domain: string, site: string) => domain === site || domain.endsWith(`.${site}`);

const knownSite = (domain: string) => JOB_SITES.find((s) => s.domains.some((d) => sameSite(domain.toLowerCase(), d)));

const SHARED_MAIL = /^(gmail|googlemail|yahoo|ymail|outlook|hotmail|live|msn|icloud|me|aol|proton|protonmail|zohomail|rediffmail)\.[a-z.]+$/;
const ENDING_ONLY = /^(co|com|org|net|ac|gov|edu)\.[a-z]{2}$/;
const MAIL_HOST = /^(www|m|e|em|mail|email|mailer|news|newsletter|alerts?|jobalerts?|jobs?|notify|notifications?|info|updates?)\./;

/** Drops mail.-style prefixes, so an alert from news.site.com and one from site.com count as one site. */
export function siteRoot(domain: string): string {
  let d = domain.toLowerCase();
  for (let rest = d.replace(MAIL_HOST, ""); rest !== d && rest.includes(".") && !ENDING_ONLY.test(rest); rest = d.replace(MAIL_HOST, "")) d = rest;
  return d;
}

export function siteName(domain: string): string {
  const known = knownSite(domain);
  if (known) return known.name;
  const word = siteRoot(domain).split(".")[0];
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export const isKnownSite = (domain: string) => knownSite(domain) !== undefined;
export const isSharedMail = (domain: string) => SHARED_MAIL.test(domain.toLowerCase());

/** Reads "unstop.com", a link or a sender's address. Gives back the site, or what to tell the person. */
export function readSite(input: string): { domain: string } | { problem: string } {
  const text = input.trim().toLowerCase();
  const named = JOB_SITES.find((s) => s.name.toLowerCase() === text);
  if (named) return { domain: named.domains[0] };
  const host = text.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].split("@").at(-1)!.split(":")[0].replace(/[>.\s]+$/, "");
  if (host.length > 100 || !/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}$/.test(host) || ENDING_ONLY.test(host)) return { problem: "Type the site’s address, like jobaaj.com." };
  if (isSharedMail(host)) return { problem: "That’s a personal email service. Type the job site’s own address." };
  return { domain: siteRoot(host) };
}
