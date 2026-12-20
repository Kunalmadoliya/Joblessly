// Pure job matching: the dedupe key and the match score against the user's profile.
import { createHash } from "node:crypto";
import type { ExtractedJob } from "./job-alert-parsers";

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b(pvt|private|ltd|limited|llp|inc|technologies|technology|solutions|india)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The same job from two alerts (or two portals) gets the same key. */
export const dedupeHash = (userId: string, job: Pick<ExtractedJob, "company" | "role" | "location">) =>
  createHash("sha256").update([userId, norm(job.company), norm(job.role), norm(job.location)].join("|")).digest("hex");

export type MatchPrefs = {
  /** Roles the user wants, from the profile (comma or newline separated). */
  roles: string;
  skills: string;
  /** Places the user would work; empty means anywhere. */
  locations: string;
  /** Experience the user has; null when unknown (then nothing is skipped for it). */
  experienceYears: number | null;
  /** Lowest yearly pay in INR; null for none. */
  salaryFloor: number | null;
  minScore: number;
};

const STOP = new Set(["and", "the", "for", "with", "role", "roles", "job", "jobs", "senior", "junior", "sr", "jr", "lead", "intern", "internship", "engineer", "developer"]);
const tokens = (s: string) => new Set(norm(s).split(" ").filter((t) => t.length >= 2 && !STOP.has(t)));
const phrases = (s: string) =>
  s
    .split(/[,\n;/]+/)
    .map((p) => norm(p))
    .filter(Boolean);

const yearly = (amount: number | null, period: ExtractedJob["salaryPeriod"]) => (amount == null ? null : period === "month" ? amount * 12 : amount);

export type MatchResult = { score: number; skipReason: string | null };

/**
 * Score 0 to 100: role 40, experience 25, location 20, pay 15. Jobs asking for far more
 * experience, or paying below the floor, are skipped with a reason. So are low scores.
 */
export function scoreJob(job: ExtractedJob, prefs: MatchPrefs): MatchResult {
  let score = 0;

  // Experience: more than a year beyond what the user has is a skip.
  if (job.experienceMin != null && prefs.experienceYears != null) {
    if (job.experienceMin > prefs.experienceYears + 1) {
      return { score: 0, skipReason: `Asks for ${job.experienceMin}+ years of experience; you have ${prefs.experienceYears}.` };
    }
    score += 25;
  } else score += 15;

  // Pay below the floor is a skip; unknown pay gets part marks.
  const floor = prefs.salaryFloor;
  const top = yearly(job.salaryMax ?? job.salaryMin, job.salaryPeriod);
  if (floor && top != null && top < floor) return { score: 0, skipReason: "Pays below your minimum." };
  score += !floor || top != null ? 15 : 8;

  // Role: a wanted role inside the job title is a full match; shared words a partial one.
  const wanted = phrases(prefs.roles);
  const title = norm(job.role);
  if (!wanted.length) score += 20;
  else if (wanted.some((p) => title.includes(p))) score += 40;
  else {
    const t = tokens(job.role);
    const overlap = [...tokens(prefs.roles)].filter((w) => t.has(w)).length;
    const skillHit = [...tokens(prefs.skills)].some((w) => t.has(w));
    score += overlap ? 25 : skillHit ? 15 : 0;
  }

  // Location: anywhere, remote, or one of the user's places.
  const places = phrases(prefs.locations);
  const loc = norm(job.location);
  if (!places.length || /remote|work from home|wfh/.test(loc) || places.some((p) => loc.includes(p))) score += 20;
  else if (!loc) score += 10;

  score = Math.min(100, score);
  if (score < prefs.minScore) return { score, skipReason: `Match score ${score} is below your minimum of ${prefs.minScore}.` };
  return { score, skipReason: null };
}

/** Where the user's experience comes from: settings first, else 0 for interns and freshers. */
export function experienceOf(settingsYears: number | null, candidateType: string | null | undefined): number | null {
  if (settingsYears != null) return settingsYears;
  return candidateType === "intern" || candidateType === "fresher" ? 0 : null;
}

/** The posting as one line for the email draft's JOB_POSTING field. */
export function jobPostingText(job: Pick<ExtractedJob, "role" | "company" | "location" | "experienceMin" | "experienceMax">): string {
  const exp =
    job.experienceMin == null ? "" : job.experienceMax != null ? `, ${job.experienceMin}-${job.experienceMax} years` : `, ${job.experienceMin}+ years`;
  return `${job.role} at ${job.company}${job.location ? `, ${job.location}` : ""}${exp}`;
}

/** Is this hour (IST) inside the user's quiet window? Windows may cross midnight. */
export function inUserQuietHours(hourIst: number, start: number, end: number): boolean {
  if (start === end) return false;
  return start < end ? hourIst >= start && hourIst < end : hourIst >= start || hourIst < end;
}

const IST_MS = 5.5 * 3600_000;

/** The first time at or after `d` outside the user's quiet window (IST). */
export function afterUserQuietHours(d: Date, start: number, end: number): Date {
  const hour = new Date(d.getTime() + IST_MS).getUTCHours();
  if (!inUserQuietHours(hour, start, end)) return d;
  const ist = new Date(d.getTime() + IST_MS);
  let target = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), end) - IST_MS;
  if (target <= d.getTime()) target += 86_400_000;
  return new Date(target);
}
