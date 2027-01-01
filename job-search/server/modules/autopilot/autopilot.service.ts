import "server-only";
import { z } from "zod";
import { HttpError } from "@/lib/api";
import { features } from "@/lib/env";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import type { AlertPortal, JobPortal } from "@/lib/db/schema";
import { siteName } from "@/lib/job-sites";
import type { autopilotSettingsInput, sendInput } from "@/lib/validators";
import { inngest } from "@/server/inngest/client";
import { inboxSyncRequested, jobAlertReceived } from "@/server/inngest/events";
import { keys } from "@/server/cache/keys";
import { rateLimit } from "@/server/cache/rate-limit";
import { cacheGet, cacheSet } from "@/server/cache/redis-safe";
import { aiEnabled, extractAlertJobs } from "@/server/integrations/openai";
import type { InboxItem } from "@/server/integrations/gmail-api";
import { assertRoomForCompany, autopilotJobLimit, refund, reserve } from "@/server/modules/billing/billing.service";
import { createCrawlJob, findCrawlJobCompanyId } from "@/server/modules/companies/companies.repository";
import { requestSend } from "@/server/modules/emails/outreach.service";
import { isSuppressed, sentToAddressSince } from "@/server/modules/emails/send-guard.repository";
import { SEND_RULES } from "@/server/modules/emails/send-rules";
import { gmailAccess, readMessageHtml } from "@/server/modules/gmail/gmail.service";
import { findInboundHtml, findAlias } from "@/server/modules/inbound/inbound.repository";
import { findProfile } from "@/server/modules/profile/profile.repository";
import { findLatestParsedResume } from "@/server/modules/resume/resume.repository";
import { createRun, findRun } from "@/server/modules/runs/runs.repository";
import { publish } from "@/server/realtime/publish";
import {
  countProcessedSince,
  enableInboxSync,
  findAlertMail,
  findBestEmailContact,
  findPosting,
  findSettings,
  insertPostings,
  insertSource,
  listPostings,
  listPostingsByHash,
  movePosting,
  saveSettings,
  updatePosting,
  type AutopilotSettingsRow,
  type JobPostingStatus,
} from "./autopilot.repository";
import { alertText, parseAlertEmail, PORTAL_NAMES, PORTAL_SENDERS, portalForSender, type ExtractedJob } from "./job-alert-parsers";
import { dedupeHash, experienceOf, jobPostingText, scoreJob } from "./job-match";

const DAY = 86_400_000;
const MONTH = 30 * DAY;
const IST_MS = 5.5 * 3600_000;

const DEFAULTS = { enabled: false, mode: "review" as const, portals: [] as JobPortal[], dailyCap: 10, minScore: 50, quietStart: 22, quietEnd: 8, experienceYears: null, salaryFloor: null, locations: "" };

const istDayStart = (now: Date) => {
  const ist = new Date(now.getTime() + IST_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_MS);
};

const PAID_ONLY = "Job Alert Autopilot comes with the Student, Pro and Power plans.";

const autopilotAvailable = () => features.gmailSync() || features.inbound();

async function alertSources(userId: string) {
  const [gmail, alias] = await Promise.all([features.gmailSync() ? gmailAccess(userId) : null, features.inbound() ? findAlias(userId) : null]);
  return { gmailRead: Boolean(gmail?.canRead), forwarding: Boolean(alias) };
}

export async function getAutopilot(userId: string) {
  const [row, limit, used, sources] = await Promise.all([findSettings(userId), autopilotJobLimit(userId), countProcessedSince(userId, new Date(Date.now() - MONTH)), alertSources(userId)]);
  const s = row ?? DEFAULTS;
  return {
    available: autopilotAvailable(),
    canForward: features.inbound(),
    canScan: sources.gmailRead,
    jobsPerMonth: limit,
    usedThisMonth: used,
    settings: {
      enabled: s.enabled && autopilotAvailable() && limit !== 0,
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
    if (!autopilotAvailable()) throw new HttpError(503, "Job Alert Autopilot isn't switched on for this app yet.", "autopilot_off");
    if ((await autopilotJobLimit(userId)) === 0) throw new HttpError(402, PAID_ONLY, "feature_locked");
  }
  const sources = input.enabled ? await alertSources(userId) : null;
  if (sources && !sources.gmailRead && !sources.forwarding) {
    const how = features.inbound() ? "Get your forwarding address below and forward your job alerts to it" : "Turn on inbox sorting in Settings first";
    throw new HttpError(412, `${how}, so Joblessly can see your job alerts.`, "alert_source_needed");
  }
  await saveSettings(userId, { ...input, mode: "review" });
  if (sources?.gmailRead) {
    await enableInboxSync(userId);
    await inngest.send(inboxSyncRequested.create({ userId }, { id: `inbox-${userId}-autopilot-${Date.now()}` })).catch((err) => console.error("autopilot: first check not queued", err));
  }
  return getAutopilot(userId);
}

export async function activeAutopilot(userId: string): Promise<AutopilotSettingsRow | null> {
  if (!autopilotAvailable()) return null;
  const s = await findSettings(userId);
  if (!s?.enabled || !s.portals.length) return null;
  return (await autopilotJobLimit(userId)) === 0 ? null : s;
}

export async function queueJobAlert(userId: string, m: InboxItem, s: AutopilotSettingsRow) {
  const portal = portalForSender(m.fromDomain, s.portals);
  if (!portal) return false;
  await inngest.send(jobAlertReceived.create({ userId, gmailMessageId: m.id, portal }, { id: `alert-${userId}-${m.id}` }));
  return true;
}

export async function extractJobs(userId: string, gmailMessageId: string, portal: AlertPortal, inboundId?: string): Promise<{ jobs: ExtractedJob[]; parsedBy: "parser" | "ai" | "none" }> {
  const html = inboundId ? await findInboundHtml(userId, inboundId) : await readMessageHtml(userId, gmailMessageId);
  if (!html?.trim()) return { jobs: [], parsedBy: "none" };
  const { jobs: parsed, expected } = parseAlertEmail(portal, html);
  const parsedBy = parsed.length ? ("parser" as const) : ("none" as const);
  // The parser only knows the layouts of our own five portals. On any other site AI reads the email first.
  const other = portal === "other";
  if (!other && parsed.length && parsed.length >= expected) return { jobs: parsed, parsedBy };
  if (!aiEnabled()) return { jobs: parsed, parsedBy };
  const from = other ? "a job site" : portal;
  const out = parsed.length ? await extractAlertJobs(from, alertText(html)).catch(() => null) : await extractAlertJobs(from, alertText(html));
  if (!out) return { jobs: parsed, parsedBy };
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
  if (jobs.length > parsed.length || (other && jobs.length)) return { jobs, parsedBy: "ai" };
  return { jobs: parsed, parsedBy };
}

export async function saveAlertJobs(userId: string, gmailMessageId: string, portal: AlertPortal, jobs: ExtractedJob[], parsedBy: "parser" | "ai" | "none") {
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

const ALL_PORTALS = Object.keys(PORTAL_SENDERS) as JobPortal[];
const ALERT_JOBS_TTL = 30 * DAY / 1000;
/** Saved when an alert has no jobs in it, so opening it again doesn't pay for reading it again. */
const NO_JOBS = "-";

/** The jobs inside one alert email. Gmail is read the first time; after that the list comes from our own data. */
export async function openAlert(userId: string, gmailMessageId: string) {
  if (!INBOX_ACCESS) throw new HttpError(503, "Job Alert Autopilot isn't switched on for this app yet.", "autopilot_off");
  if ((await autopilotJobLimit(userId)) === 0) throw new HttpError(402, PAID_ONLY, "feature_locked");
  const mail = await findAlertMail(userId, gmailMessageId);
  if (!mail) throw new HttpError(404, "That job alert isn't in your list.");
  const portal = portalForSender(mail.fromDomain, ALL_PORTALS) ?? "other";
  const site = portal === "other" ? siteName(mail.fromDomain) : PORTAL_NAMES[portal];

  const key = keys.alertJobs(userId, gmailMessageId);
  const known = await cacheGet(key);
  if (known === NO_JOBS) return { site, items: [] };
  let hashes = known ? known.split(",") : [];
  if (!hashes.length) {
    await rateLimit(`alert-open:${userId}`, 60, 3600, "new job alerts an hour");
    const { jobs, parsedBy } = await extractJobs(userId, gmailMessageId, portal);
    await saveAlertJobs(userId, gmailMessageId, portal, jobs, parsedBy);
    hashes = [...new Set(jobs.map((j) => dedupeHash(userId, j)))];
    await cacheSet(key, hashes.join(",") || NO_JOBS, ALERT_JOBS_TTL);
  }
  return { site, items: await listPostingsByHash(userId, hashes) };
}

type Claim = { go: false; reason: string } | { go: true; crawlJobId: string; query: string; siteCredit: string };

export async function claimJob(userId: string, postingId: string, now = new Date()): Promise<Claim> {
  const posting = await findPosting(userId, postingId);
  if (!posting || posting.status !== "new") return { go: false, reason: "Already handled." };
  const skip = async (reason: string) => {
    await movePosting(userId, postingId, ["new"], { status: "skipped", statusReason: reason });
    return { go: false as const, reason };
  };

  const s = await activeAutopilot(userId);
  if (!s) return skip("Job Alert Autopilot is off.");
  if (!(await findProfile(userId))?.resumeText.trim()) return skip("Upload your resume first, so AI can write the email.");
  const limit = await autopilotJobLimit(userId);
  if (limit !== null && (await countProcessedSince(userId, new Date(now.getTime() - MONTH))) >= limit) {
    return skip(`You've used all ${limit} Job Alert Autopilot jobs for this month.`);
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

export async function finishJobDraft(userId: string, postingId: string, runId: string) {
  const run = await findRun(userId, runId);
  const output = z.object({ id: z.string() }).safeParse(run?.result);
  if (run?.status !== "done" || !output.success) return failJob(userId, postingId, run?.error ?? "AI couldn't write the email.");
  const row = await movePosting(userId, postingId, ["ready"], { status: "drafted", emailId: output.data.id, siteCredit: null });
  if (row) await publish(userId, { type: "autopilot.job_ready", postingId, companyName: row.companyName, role: row.role });
  return row?.id ?? null;
}

export async function failJob(userId: string, postingId: string, reason: string, extra: { companyId?: string | null } = {}): Promise<null> {
  const posting = await findPosting(userId, postingId);
  if (!posting || posting.status === "drafted" || posting.status === "sent") return null;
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
