import "server-only";
import { z } from "zod";
import { HttpError } from "@/lib/api";
import { features } from "@/lib/env";
import type { JobPortal } from "@/lib/db/schema";
import type { autopilotSettingsInput, sendInput } from "@/lib/validators";
import { inngest } from "@/server/inngest/client";
import { jobAlertReceived } from "@/server/inngest/events";
import { aiEnabled, extractAlertJobs } from "@/server/integrations/openai";
import type { InboxItem } from "@/server/integrations/gmail-api";
import { assertRoomForCompany, autopilotJobLimit, refund, reserve } from "@/server/modules/billing/billing.service";
import { createCrawlJob, findCrawlJobCompanyId } from "@/server/modules/companies/companies.repository";
import { requestSend } from "@/server/modules/emails/outreach.service";
import { isSuppressed, sentToAddressSince } from "@/server/modules/emails/send-guard.repository";
import { SEND_RULES } from "@/server/modules/emails/send-rules";
import { gmailAccess, readMessageHtml } from "@/server/modules/gmail/gmail.service";
import { findProfile } from "@/server/modules/profile/profile.repository";
import { findLatestParsedResume } from "@/server/modules/resume/resume.repository";
import { createRun, findRun } from "@/server/modules/runs/runs.repository";
import { publish } from "@/server/realtime/publish";
import {
  countProcessedSince,
  findBestEmailContact,
  findPosting,
  findSettings,
  insertPostings,
  insertSource,
  listPostings,
  movePosting,
  saveSettings,
  updatePosting,
  type AutopilotSettingsRow,
  type JobPostingStatus,
} from "./autopilot.repository";
import { alertText, parseJobAlert, portalForSender, type ExtractedJob } from "./job-alert-parsers";
import { dedupeHash, experienceOf, jobPostingText, scoreJob } from "./job-match";

// Job Alert Autopilot, behind GMAIL_SYNC_ENABLED. Job alerts from the portals the user picked
// become drafted emails in a review queue. Nothing is ever sent without the user's approval.
// Only extracted job fields are stored: the alert's HTML is read in memory and dropped.

const DAY = 86_400_000;
const MONTH = 30 * DAY;
const IST_MS = 5.5 * 3600_000;

const DEFAULTS = { enabled: false, mode: "review" as const, portals: [] as JobPortal[], dailyCap: 10, minScore: 50, quietStart: 22, quietEnd: 8, experienceYears: null, salaryFloor: null, locations: "" };

const istDayStart = (now: Date) => {
  const ist = new Date(now.getTime() + IST_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_MS);
};

/** Settings, the plan's monthly jobs and how many were used in the last 30 days. */
export async function getAutopilot(userId: string) {
  const [row, limit, used] = await Promise.all([findSettings(userId), autopilotJobLimit(userId), countProcessedSince(userId, new Date(Date.now() - MONTH))]);
  const s = row ?? DEFAULTS;
  return {
    available: features.gmailSync(),
    jobsPerMonth: limit,
    usedThisMonth: used,
    settings: {
      enabled: s.enabled && features.gmailSync() && limit !== 0,
      mode: "review" as const,
      portals: s.portals,
      dailyCap: s.dailyCap,
      minScore: s.minScore,
      quietStart: s.quietStart,
      quietEnd: s.quietEnd,
      experienceYears: s.experienceYears,
      salaryFloor: s.salaryFloor,
      locations: s.locations,
    },
  };
}

export async function updateAutopilot(userId: string, input: z.infer<typeof autopilotSettingsInput>) {
  if (input.enabled) {
    if (!features.gmailSync()) throw new HttpError(503, "Autopilot isn't switched on for this app yet.", "autopilot_off");
    if ((await autopilotJobLimit(userId)) === 0) throw new HttpError(402, "Job Alert Autopilot is in the Pro and Power plans. Pick one to use it.", "feature_locked");
    if (!(await gmailAccess(userId)).canRead) throw new HttpError(412, "Turn on inbox sorting in Settings first, so Joblessly can read your job alerts.", "gmail_read_needed");
  }
  await saveSettings(userId, { ...input, mode: "review" });
  return getAutopilot(userId);
}

/** Autopilot's settings when it runs for this user right now, else null. */
export async function activeAutopilot(userId: string): Promise<AutopilotSettingsRow | null> {
  if (!features.gmailSync()) return null;
  const s = await findSettings(userId);
  if (!s?.enabled || !s.portals.length) return null;
  return (await autopilotJobLimit(userId)) === 0 ? null : s;
}

/** From the inbox sync: queue an alert from one of the user's portals. Other mail is ignored. */
export async function queueJobAlert(userId: string, m: InboxItem, s: AutopilotSettingsRow) {
  const portal = portalForSender(m.fromDomain, s.portals);
  if (!portal) return false;
  await inngest.send(jobAlertReceived.create({ userId, gmailMessageId: m.id, portal }, { id: `alert-${userId}-${m.id}` }));
  return true;
}

/** Read the alert and pull out its jobs: the portal's parser first, then AI. Returns fields only. */
export async function extractJobs(userId: string, gmailMessageId: string, portal: JobPortal): Promise<{ jobs: ExtractedJob[]; parsedBy: "parser" | "ai" | "none" }> {
  const html = await readMessageHtml(userId, gmailMessageId);
  const parsed = parseJobAlert(portal, html);
  if (parsed.length) return { jobs: parsed, parsedBy: "parser" };
  if (!aiEnabled()) return { jobs: [], parsedBy: "none" };
  const out = await extractAlertJobs(portal, alertText(html));
  const jobs = out.jobs
    .filter((j) => j.role.trim() && j.company.trim())
    .map((j) => ({
      role: j.role.trim().slice(0, 160),
      company: j.company.trim().slice(0, 160),
      location: j.location.trim().slice(0, 160),
      salaryMin: j.salary_min,
      salaryMax: j.salary_max,
      salaryPeriod: j.salary_period,
      experienceMin: j.experience_min,
      experienceMax: j.experience_max,
      jobUrl: j.job_url && /^https?:\/\//.test(j.job_url) ? j.job_url.slice(0, 500) : null,
    }));
  return { jobs, parsedBy: jobs.length ? "ai" : "none" };
}

/**
 * Save the alert's jobs once: duplicates are dropped, each job is scored, and poor matches
 * are skipped with a reason. Returns the jobs to process, best match first.
 */
export async function saveAlertJobs(userId: string, gmailMessageId: string, portal: JobPortal, jobs: ExtractedJob[], parsedBy: "parser" | "ai" | "none") {
  const sourceId = await insertSource({ userId, portal, gmailMessageId, jobsFound: jobs.length, parsedBy });
  if (!sourceId || !jobs.length) return [];
  const [s, profile] = await Promise.all([findSettings(userId), findProfile(userId)]);
  const prefs = {
    roles: profile?.targetRoles ?? "",
    skills: profile?.skills ?? "",
    locations: s?.locations || profile?.city || "",
    experienceYears: experienceOf(s?.experienceYears ?? null, profile?.candidateType),
    salaryFloor: s?.salaryFloor ?? null,
    minScore: s?.minScore ?? DEFAULTS.minScore,
  };
  const rows = jobs.map((j) => {
    const m = scoreJob(j, prefs);
    return {
      userId,
      sourceId,
      portal,
      role: j.role,
      companyName: j.company,
      location: j.location,
      salaryMin: j.salaryMin,
      salaryMax: j.salaryMax,
      salaryPeriod: j.salaryPeriod,
      experienceMin: j.experienceMin,
      experienceMax: j.experienceMax,
      jobUrl: j.jobUrl,
      dedupeHash: dedupeHash(userId, j),
      matchScore: m.score,
      status: (m.skipReason ? "skipped" : "new") as JobPostingStatus,
      statusReason: m.skipReason,
    };
  });
  const inserted = await insertPostings(rows);
  return inserted
    .filter((r) => r.status === "new")
    .sort((a, b) => b.matchScore - a.matchScore)
    .map((r) => r.id);
}

type Claim = { go: false; reason: string } | { go: true; crawlJobId: string; query: string; siteCredit: string };

/**
 * Start a job: check the kill switch, the monthly and daily caps and the list size, then take
 * 1 company search and 1 draft credit. Out of anything: the job is skipped with the reason.
 */
export async function claimJob(userId: string, postingId: string, now = new Date()): Promise<Claim> {
  const posting = await findPosting(userId, postingId);
  if (!posting || posting.status !== "new") return { go: false, reason: "Already handled." };
  const skip = async (reason: string) => {
    await movePosting(userId, postingId, ["new"], { status: "skipped", statusReason: reason });
    return { go: false as const, reason };
  };

  const s = await activeAutopilot(userId);
  if (!s) return skip("Autopilot is off.");
  const limit = await autopilotJobLimit(userId);
  if (limit !== null && (await countProcessedSince(userId, new Date(now.getTime() - MONTH))) >= limit) {
    return skip(`You've used all ${limit} Autopilot jobs for this month.`);
  }
  if ((await countProcessedSince(userId, istDayStart(now))) >= s.dailyCap) return skip(`Today's limit of ${s.dailyCap} jobs is reached.`);
  try {
    await assertRoomForCompany(userId);
  } catch (err) {
    if (err instanceof HttpError) return skip(err.message);
    throw err;
  }

  const siteCredit = await reserve(userId, "site");
  if (!siteCredit) return skip("You're out of company searches.");
  const draftCredit = await reserve(userId, "draft");
  if (!draftCredit) {
    await refund(userId, siteCredit);
    return skip("You're out of AI drafts.");
  }
  const claimed = await movePosting(userId, postingId, ["new"], { status: "enriching", processedAt: now, siteCredit, draftCredit, statusReason: null });
  if (!claimed) {
    await refund(userId, siteCredit);
    await refund(userId, draftCredit);
    return { go: false, reason: "Already handled." };
  }
  const crawlJobId = await createCrawlJob(userId, posting.companyName);
  return { go: true, crawlJobId, query: posting.companyName, siteCredit };
}

/**
 * After the crawl: pick the company's best email and start the draft run with the job's
 * details. Returns the run id, or null when there's no one to email.
 */
export async function startJobDraft(userId: string, postingId: string, crawlJobId: string): Promise<string | null> {
  const posting = await findPosting(userId, postingId);
  if (!posting || posting.status !== "enriching") return null;
  const companyId = await findCrawlJobCompanyId(userId, crawlJobId);
  const contact = companyId ? await findBestEmailContact(companyId) : null;
  if (!companyId || !contact) return failJob(userId, postingId, "No HR email found for this company.", { companyId });
  if (await isSuppressed(userId, contact.value)) return failJob(userId, postingId, `${contact.value} asked not to be emailed.`, { companyId });
  if (await sentToAddressSince(userId, contact.value, new Date(Date.now() - SEND_RULES.repeatDays * DAY))) {
    return failJob(userId, postingId, `You emailed ${contact.value} in the last ${SEND_RULES.repeatDays} days.`, { companyId });
  }

  const hasResume = Boolean((await findLatestParsedResume(userId))?.filePath);
  const input = {
    companyId,
    toAddress: contact.value,
    attachResume: hasResume,
    targetRole: posting.role,
    jobPosting: jobPostingText({ ...posting, company: posting.companyName }),
    kind: "autopilot" as const,
  };
  const run = await createRun(userId, "email_draft", input, posting.draftCredit);
  await updatePosting(userId, postingId, { status: "ready", companyId, draftCredit: null });
  return run.id;
}

/** After the draft run: put the job in the review queue and tell the user. */
export async function finishJobDraft(userId: string, postingId: string, runId: string) {
  const run = await findRun(userId, runId);
  const output = z.object({ id: z.string() }).safeParse(run?.result);
  if (run?.status !== "done" || !output.success) return failJob(userId, postingId, run?.error ?? "AI couldn't write the email.");
  const row = await movePosting(userId, postingId, ["ready"], { status: "drafted", emailId: output.data.id, siteCredit: null });
  if (row) await publish(userId, { type: "autopilot.job_ready", postingId, companyName: row.companyName, role: row.role });
  return row?.id ?? null;
}

/** The job couldn't be finished: mark it and give back any credit not yet used. */
export async function failJob(userId: string, postingId: string, reason: string, extra: { companyId?: string | null } = {}): Promise<null> {
  const posting = await findPosting(userId, postingId);
  if (!posting || posting.status === "drafted" || posting.status === "sent") return null;
  // A refund of a credit already used (committed) does nothing, so both are safe to give back.
  if (posting.siteCredit) await refund(userId, posting.siteCredit).catch(() => undefined);
  if (posting.draftCredit) await refund(userId, posting.draftCredit).catch(() => undefined);
  await updatePosting(userId, postingId, { status: "failed", statusReason: reason.slice(0, 300), siteCredit: null, draftCredit: null, ...(extra.companyId ? { companyId: extra.companyId } : {}) });
  return null;
}

const QUEUES: Record<string, JobPostingStatus[] | null> = {
  review: ["drafted"],
  working: ["new", "enriching", "ready"],
  done: ["sent", "skipped", "failed"],
  all: null,
};

export async function listJobs(userId: string, view: keyof typeof QUEUES = "review") {
  return listPostings(userId, QUEUES[view] ?? null);
}

/** "Mail it": send the drafted email through the normal send path (send guard included). */
export async function approveJob(userId: string, postingId: string, input: z.infer<typeof sendInput>) {
  const posting = await findPosting(userId, postingId);
  if (!posting) throw new HttpError(404, "That job isn't in your list.");
  if (posting.status !== "drafted" || !posting.emailId) throw new HttpError(409, "This job has no email waiting for approval.");
  const result = await requestSend(userId, posting.emailId, input);
  await movePosting(userId, postingId, ["drafted"], { status: "sent" });
  return result;
}

export async function skipJob(userId: string, postingId: string) {
  const row = await movePosting(userId, postingId, ["new", "ready", "drafted"], { status: "skipped", statusReason: "You skipped it." });
  if (!row) throw new HttpError(409, "This job can't be skipped now.");
  return { skipped: true };
}
