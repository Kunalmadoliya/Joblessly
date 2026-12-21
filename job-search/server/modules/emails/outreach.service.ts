import "server-only";
import { z } from "zod";
import { aiEnabled, writeEmailDraft } from "@/server/integrations/openai";
import { HttpError } from "@/lib/api";
import { commit, spend } from "@/server/modules/billing/billing.service";
import { guardSend } from "./send-guard";
import { recall, remember } from "@/server/modules/memory/memory.service";
import { rateLimit } from "@/server/cache/rate-limit";
import type { draftInput, sendInput } from "@/lib/validators";
import { inngest } from "@/server/inngest/client";
import { draftRequested, emailSendApproved } from "@/server/inngest/events";
import { findCompany } from "@/server/modules/companies/companies.repository";
import { findProfile } from "@/server/modules/profile/profile.repository";
import { findLatestParsedResume } from "@/server/modules/resume/resume.repository";
import { createRun, findRun, markRunDone, markRunRunning } from "@/server/modules/runs/runs.repository";
import { failRun } from "@/server/modules/runs/runs.service";
import { FREE_REGENERATIONS } from "@/lib/billing/plans";
import {
  claimFreeRegeneration,
  findEmail,
  findOpenDraft,
  findUserName,
  markEmailSending,
  returnFreeRegeneration,
  upsertDraft,
} from "./emails.repository";
import { checkDraft } from "./draft-checks";
import { buildDraftUserMessage, draftInputText, DRAFT_SYSTEM_PROMPT, firstSentences, type DraftContext } from "./draft-prompt";
import { tidyDraftBody } from "./tidy-draft";

type DraftInput = z.infer<typeof draftInput>;
type SendInput = z.infer<typeof sendInput>;

// What the draft run stores as input, checked again when the background step reads it.
// freeRewriteOf: the draft this run rewrites for free, so a failed run can give the rewrite back.
const draftRunInput = z.object({
  companyId: z.string(),
  toAddress: z.string(),
  instructions: z.string().optional(),
  attachResume: z.boolean().optional(),
  freeRewriteOf: z.string().optional(),
  // Set by Autopilot: the job the email applies for. The draft is an Autopilot email (paced, with the opt-out footer).
  targetRole: z.string().optional(),
  jobPosting: z.string().optional(),
  kind: z.enum(["manual", "autopilot"]).optional(),
});

// ---- Draft: API side ----

/**
 * Start writing a draft in the background. A new draft uses 1 draft credit; rewriting an
 * unsent draft to the same address is free FREE_REGENERATIONS times, then uses a credit.
 */
export async function requestDraft(userId: string, input: DraftInput) {
  if (!aiEnabled()) throw new HttpError(503, "AI drafting is off: add OPENAI_API_KEY to the server's environment.", "ai_disabled");
  await rateLimit(`draft-min:${userId}`, 10, 60, "AI drafts a minute");
  await rateLimit(`draft:${userId}`, 60, 86_400, "AI drafts a day");
  if (!(await findCompany(input.companyId))) throw new HttpError(404, "That company isn't in your list.");

  const open = await findOpenDraft(userId, input.companyId, input.toAddress);
  const free = open ? await claimFreeRegeneration(userId, open.id, FREE_REGENERATIONS) : false;
  const credit = free ? null : await spend(userId, "draft");
  const run = await createRun(userId, "email_draft", { ...input, ...(free && open ? { freeRewriteOf: open.id } : {}) }, credit);
  await inngest.send(draftRequested.create({ runId: run.id, userId }, { id: `draft-${run.id}` }));
  return { runId: run.id, status: run.status };
}

/** Called once, after the last retry fails: fail the run, refund its credit or give back its free rewrite. */
export async function failDraftRun(userId: string, runId: string, message: string) {
  const run = await findRun(userId, runId);
  await failRun(userId, runId, message);
  const input = run ? draftRunInput.safeParse(run.input) : null;
  if (input?.success && input.data.freeRewriteOf) await returnFreeRegeneration(userId, input.data.freeRewriteOf);
}

// ---- Draft: background steps ----

export type ComposedDraft = {
  subject: string;
  body: string;
  needsProfile: boolean;
  remembered: number;
  usedFacts: string[];
  skippedBecauseMissing: string[];
};

/** The AI's draft broke the rules twice. Retrying the step won't help. */
export class DraftRejected extends Error {}

/** A phone number from the sign-off text, for profiles saved before the phone field existed. */
const phoneFrom = (signature: string) => signature.match(/\+?\d[\d\s-]{8,}\d/)?.[0]?.trim() ?? "";

/**
 * Step 1: ask the AI for the draft, using only the profile, the company and remembered facts.
 * Every draft is checked in code; a draft that breaks a rule gets one retry, then the run fails.
 */
export async function composeDraft(userId: string, runId: string): Promise<ComposedDraft | null> {
  const run = await findRun(userId, runId);
  if (!run || run.status === "done" || run.status === "failed") return null;
  await markRunRunning(userId, runId);
  const input = draftRunInput.parse(run.input);

  const company = await findCompany(input.companyId);
  if (!company) throw new Error("Company no longer exists.");
  const [profile, senderName, resumeFile] = await Promise.all([findProfile(userId), findUserName(userId), findLatestParsedResume(userId)]);
  const memories = await recall(userId, [company.name, company.summary ?? "", company.hiringRoles.join(", "), input.instructions ?? ""].join("\n"), 3).catch(() => []);
  const resumeText = profile?.resumeText ?? "";

  const ctx: DraftContext = {
    candidate: {
      name: senderName,
      headline: profile?.headline ?? "",
      city: profile?.city ?? "",
      currentRole: profile?.currentRole ?? "",
      // Remembered facts are the most relevant; with none yet, the start of the resume stands in.
      topProjects: memories.length ? memories : resumeText ? [resumeText.slice(0, 800)] : [],
      skills: profile?.skills ?? "",
      portfolio: profile?.portfolioUrl ?? "",
      phone: profile?.phone || phoneFrom(profile?.signature ?? ""),
      candidateType: (["intern", "fresher", "experienced"] as const).find((t) => t === profile?.candidateType) ?? "",
      preferredArea: profile?.targetRoles ?? "",
    },
    company: { name: company.name, whatTheyDo: firstSentences(company.summary), location: "" },
    targetRole: input.targetRole ?? "",
    jobPosting: input.jobPosting ?? "",
    recipientName: "",
    resumeAttached: (input.attachResume ?? true) && Boolean(resumeFile?.filePath),
    language: "English",
    senderNotes: input.instructions ?? "",
  };
  const user = buildDraftUserMessage(ctx);
  const facts = { name: ctx.candidate.name, phone: ctx.candidate.phone, inputs: draftInputText(ctx), internshipRole: /\bintern/i.test(ctx.targetRole) };

  let problems: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const raw = await writeEmailDraft(DRAFT_SYSTEM_PROMPT, user, problems);
    const draft = { ...raw, body: tidyDraftBody(raw.body) };
    problems = checkDraft(draft, facts);
    if (!problems.length) {
      return {
        subject: draft.subject,
        body: draft.body,
        needsProfile: !resumeText,
        remembered: memories.length,
        usedFacts: draft.used_facts,
        skippedBecauseMissing: draft.skipped_because_missing,
      };
    }
  }
  throw new DraftRejected(`The draft broke the email rules twice: ${problems.join(" ")}`);
}

/** Step 2: save the draft and finish the run. Safe to repeat: the draft row is upserted. */
export async function saveDraft(userId: string, runId: string, draft: ComposedDraft) {
  const run = await findRun(userId, runId);
  if (!run || run.status === "done") return;
  const input = draftRunInput.parse(run.input);
  const email = await upsertDraft(userId, input.companyId, input.toAddress, {
    subject: draft.subject,
    body: draft.body,
    usedFacts: draft.usedFacts,
    skippedBecauseMissing: draft.skippedBecauseMissing,
    ...(input.kind ? { kind: input.kind } : {}),
  });
  if (input.instructions && input.instructions.trim().length >= 8) {
    await remember(userId, [{ content: input.instructions.trim(), source: "note" }]).catch(() => undefined);
  }
  // Same shape the draft endpoint returned before it moved to the background.
  await markRunDone(userId, runId, { id: email.id, ...draft });
  await commit(userId, run.creditKey);
}

// ---- Send: API side ----

/** Approve a draft: take 1 email send, mark it sending, and send from Gmail in the background. */
export async function requestSend(userId: string, emailId: string, input: SendInput) {
  const email = await findEmail(userId, emailId);
  if (!email) throw new HttpError(404, "That draft doesn't exist.");
  if (email.status === "sent" || email.status === "sending") throw new HttpError(409, "This email was already sent.");

  await rateLimit(`send:${userId}`, 20, 60, "sends a minute");
  // Every send rule (Gmail connected, caps, suppression, repeats, per-contact cap, content) runs here,
  // and again in the worker right before Gmail is called.
  await guardSend(userId, { to: input.toAddress, body: input.body, companyId: email.companyId, kind: email.kind, emailId });

  if (input.attachResume && !(await findLatestParsedResume(userId))?.filePath) {
    throw new HttpError(400, "Upload your resume in Profile to attach it.", "no_resume");
  }

  const periodKey = await spend(userId, "email");
  await markEmailSending(userId, emailId, { toAddress: input.toAddress, subject: input.subject, body: input.body });
  await inngest.send(
    emailSendApproved.create({ emailId, userId, periodKey, attachResume: input.attachResume === true }, { id: `send-${emailId}-${Date.now()}` }),
  );
  return { queued: true };
}
