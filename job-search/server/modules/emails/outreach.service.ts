import "server-only";
import { z } from "zod";
import { aiEnabled, writeEmailDraft } from "@/server/integrations/openai";
import { HttpError } from "@/lib/api";
import { commit, refund, spend } from "@/server/modules/billing/billing.service";
import { guardSend } from "./send-guard";
import { factsForEmail, factsForRewrite, remember } from "@/server/modules/memory/memory.service";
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
  isUnsent,
  markEmailFailed,
  markEmailSending,
  returnFreeRegeneration,
  rewriteEmail,
  upsertDraft,
} from "./emails.repository";
import { ADJUSTMENT, ADJUSTMENTS, EMAIL_TEMPLATES, SHORTER_WORDS } from "@/lib/email-style";
import { buildClosing, checkDraft, factIsGrounded, factIsSaid, hasTerm, isStudentText, neverTerms, repairDraft, withoutStudentBits, withSubjects } from "./draft-checks";
import { buildDraftSystemPrompt, buildDraftUserMessage, draftInputText, firstSentences, type DraftContext } from "./draft-prompt";
import { styleForDraft } from "./style.service";
import { tidyDraftBody } from "./tidy-draft";

const DRAFT_ATTEMPTS = 3;

type DraftInput = z.infer<typeof draftInput>;
type SendInput = z.infer<typeof sendInput>;

/** A change in the user's own words can make an email much longer or shorter. */
const REWRITE_WORDS = { min: 20, max: 200 };

const draftRunInput = z.object({
  companyId: z.string(),
  emailId: z.string().optional(),
  factIds: z.array(z.string()).optional(),
  toAddress: z.string(),
  instructions: z.string().optional(),
  attachResume: z.boolean().optional(),
  freeRewriteOf: z.string().optional(),
  targetRole: z.string().optional(),
  jobPosting: z.string().optional(),
  adjust: z.enum(ADJUSTMENTS).optional(),
  currentBody: z.string().optional(),
  kind: z.enum(["manual", "autopilot"]).optional(),
});

export async function requestDraft(userId: string, input: DraftInput) {
  if (!aiEnabled()) throw new HttpError(503, "AI drafting is off: add OPENAI_API_KEY to the server's environment.", "ai_disabled");
  await rateLimit(`draft-min:${userId}`, 10, 60, "AI drafts a minute");
  await rateLimit(`draft:${userId}`, 60, 86_400, "AI drafts a day");
  if (!(await findCompany(input.companyId))) throw new HttpError(404, "That company isn't in your list.");
  if (!(await findProfile(userId))?.resumeText.trim()) throw new HttpError(412, "AI writes your emails from your resume. Add it in Profile, then come back.", "resume_needed");

  const open = input.emailId ? await findEmail(userId, input.emailId) : await findOpenDraft(userId, input.companyId, input.toAddress);
  if (input.emailId && open?.companyId !== input.companyId) throw new HttpError(404, "That draft doesn't exist.");
  if (input.emailId && open && !isUnsent(open)) throw new HttpError(409, "This email was already sent, so it can't be changed.");
  const free = open ? await claimFreeRegeneration(userId, open.id, FREE_REGENERATIONS) : false;
  const credit = free ? null : await spend(userId, "draft");
  const run = await createRun(userId, "email_draft", { ...input, ...(free && open ? { freeRewriteOf: open.id } : {}) }, credit);
  await inngest.send(draftRequested.create({ runId: run.id, userId }, { id: `draft-${run.id}` }));
  return { runId: run.id, status: run.status };
}

export async function failDraftRun(userId: string, runId: string, message: string) {
  const run = await findRun(userId, runId);
  await failRun(userId, runId, message);
  const input = run ? draftRunInput.safeParse(run.input) : null;
  if (input?.success && input.data.freeRewriteOf) await returnFreeRegeneration(userId, input.data.freeRewriteOf);
}

export type ComposedDraft = {
  subject: string;
  body: string;
  needsProfile: boolean;
  remembered: number;
  usedFacts: string[];
  skippedBecauseMissing: string[];
  /** Facts the user wanted that AI still left out. */
  missedFacts: string[];
};

export class DraftRejected extends Error {}

const phoneFrom = (signature: string) => signature.match(/\+?\d[\d\s-]{8,}\d/)?.[0]?.trim() ?? "";

export async function composeDraft(userId: string, runId: string): Promise<ComposedDraft | null> {
  const run = await findRun(userId, runId);
  if (!run || run.status === "done" || run.status === "failed") return null;
  await markRunRunning(userId, runId);
  const input = draftRunInput.parse(run.input);

  const company = await findCompany(input.companyId);
  if (!company) throw new Error("Company no longer exists.");
  const [profile, senderName, resumeFile] = await Promise.all([findProfile(userId), findUserName(userId), findLatestParsedResume(userId)]);
  const currentBody = input.currentBody?.trim() ?? "";
  const saved = currentBody ? (input.emailId ? await findEmail(userId, input.emailId) : await findOpenDraft(userId, input.companyId, input.toAddress)) : null;
  const about = [company.summary ?? "", company.hiringRoles.join(", "), input.targetRole ?? "", input.jobPosting ?? ""].join("\n");
  const { must: wanted, others, dropped } = currentBody
    ? { ...(await factsForRewrite(userId, saved?.usedFacts ?? [], input.factIds)), others: [] as string[] }
    : { ...(await factsForEmail(userId, about, input.factIds)), dropped: [] as string[] };
  const { style, notes, otherCompanies } = await styleForDraft(userId, profile);
  const template = EMAIL_TEMPLATES[input.adjust ? ADJUSTMENT[input.adjust].template : style.template];
  const ownVoice = !input.adjust && (style.describe !== "" || notes.length > 0);
  // Someone's own voice can be shorter than the template allows.
  const notMentioned = neverTerms(style.never);
  const must = wanted.filter((f) => !notMentioned.some((t) => hasTerm(f, t)));
  const ownChange = currentBody !== "" && !input.adjust;
  const fits = input.adjust === "shorter" ? SHORTER_WORDS : ownChange ? REWRITE_WORDS : ownVoice ? { ...template.words, min: Math.min(template.words.min, 45) } : template.words;
  // A short email still has to have room for the facts the user picked.
  const words = { ...fits, max: fits.max + 12 * Math.max(0, must.length - (fits.max < 80 ? 1 : 2)) };
  const resumeText = profile?.resumeText ?? "";
  const internshipRole = /\bintern/i.test(input.targetRole ?? "");
  const clean = (s: string) => (internshipRole ? s : withoutStudentBits(s));
  const facts = others.filter((m) => internshipRole || !isStudentText(m));
  const change = [
    input.adjust === "shorter" && must.length ? "Make it clearly shorter. Keep the facts in MUST_INCLUDE and drop the weaker ones." : input.adjust ? ADJUSTMENT[input.adjust].rule : "",
    input.instructions?.trim() ?? "",
    must.some((f) => !factIsSaid(f, currentBody)) ? "Work in every fact from MUST_INCLUDE that the draft doesn't have yet." : "",
    dropped.length ? `Take these facts out: ${dropped.map((f) => `"${f}"`).join("; ")}.` : "",
  ].filter(Boolean).join(" ");

  const ctx: DraftContext = {
    candidate: {
      name: senderName,
      headline: clean(profile?.headline ?? ""),
      city: profile?.city ?? "",
      currentRole: profile?.currentRole ?? "",
      topProjects: facts.length || must.length || currentBody ? facts : resumeText ? [resumeText.slice(0, 800)] : [],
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
    senderNotes: currentBody ? "" : (input.instructions ?? ""),
    mustInclude: must,
    style: {
      words,
      ...(ownChange ? { length: "about as many as CURRENT_DRAFT has, unless CHANGE asks for something else" } : {}),
      greeting: ownChange || input.adjust === "shorter" ? "the one in CURRENT_DRAFT, unless CHANGE asks for another" : style.greeting ? `${style.greeting} (use exactly this)` : ownVoice ? "one that fits their own style, without a name" : `${template.greeting} (use exactly this)`,
      describe: style.describe,
      learned: notes,
      always: style.always,
      never: style.never,
    },
    rewrite: currentBody ? { change: change || "Write it again in a fresh way, with the same facts.", body: currentBody } : null,
  };
  const closing = buildClosing({
    signOff: style.signOff,
    defaultSignOff: template.signOff,
    signature: profile?.signature ?? "",
    name: ctx.candidate.name,
    phone: ctx.candidate.phone,
    keepStudent: internshipRole,
  });
  const system = buildDraftSystemPrompt(template, ownVoice);
  const user = buildDraftUserMessage(ctx);
  const draftFacts = { name: ctx.candidate.name, phone: ctx.candidate.phone, inputs: draftInputText(ctx), internshipRole, words, closing, never: style.never, otherCompanies, mustInclude: must, asked: [input.instructions ?? "", ...must].join("\n") };
  const done = (draft: { subject: string; body: string; used_facts: string[]; skipped_because_missing: string[] }) => ({
    subject: draft.subject,
    body: draft.body,
    needsProfile: !resumeText,
    remembered: facts.length + must.length,
    usedFacts: [
      ...new Set([
        ...[...must, ...facts, ...(saved?.usedFacts ?? []).filter((f) => !dropped.includes(f))].filter((f) => factIsSaid(f, draft.body, draft.used_facts)),
        ...draft.used_facts.filter((f) => factIsGrounded(f, draftFacts.inputs)),
      ]),
    ],
    missedFacts: wanted.filter((f) => !must.includes(f) || !factIsSaid(f, draft.body, draft.used_facts)),
    skippedBecauseMissing: draft.skipped_because_missing,
  });

  let problems: string[] = [];
  for (let attempt = 0; attempt < DRAFT_ATTEMPTS; attempt++) {
    const raw = await writeEmailDraft(system, user, problems);
    const draft = { ...raw, ...repairDraft({ subject: raw.subject, body: withSubjects(tidyDraftBody(raw.body), must) }, ctx.candidate.name, ctx.candidate.phone, closing) };
    problems = checkDraft(draft, draftFacts);
    if (!problems.length) return done(draft);
    if (attempt === DRAFT_ATTEMPTS - 1 && !checkDraft(draft, draftFacts, { lenient: true }).length) return done(draft);
  }
  throw new DraftRejected(`The AI draft kept breaking the email rules: ${problems.join(" ")}`);
}

export async function saveDraft(userId: string, runId: string, draft: ComposedDraft) {
  const run = await findRun(userId, runId);
  if (!run || run.status === "done") return;
  const input = draftRunInput.parse(run.input);
  const content = { subject: draft.subject, body: draft.body, usedFacts: draft.usedFacts, skippedBecauseMissing: draft.skippedBecauseMissing };
  const email = input.emailId
    ? await rewriteEmail(userId, input.emailId, content)
    : await upsertDraft(userId, input.companyId, input.toAddress, { ...content, ...(input.kind ? { kind: input.kind } : {}) });
  if (!email) return failDraftRun(userId, runId, "This email was sent while AI was writing, so it wasn't changed.");
  if (!input.currentBody && input.instructions && input.instructions.trim().length >= 8) {
    await remember(userId, [{ content: input.instructions.trim(), source: "note" }]).catch(() => undefined);
  }
  await markRunDone(userId, runId, { id: email.id, ...draft });
  await commit(userId, run.creditKey);
}

export async function requestSend(userId: string, emailId: string, input: SendInput) {
  const email = await findEmail(userId, emailId);
  if (!email?.companyId) throw new HttpError(404, "That draft doesn't exist.");
  if (email.status === "sent" || email.status === "sending") throw new HttpError(409, "This email was already sent.");

  await rateLimit(`send:${userId}`, 20, 60, "sends a minute");
  await guardSend(userId, { to: input.toAddress, body: input.body, companyId: email.companyId, kind: email.kind, emailId });

  if (input.attachResume && !(await findLatestParsedResume(userId))?.filePath) {
    throw new HttpError(400, "Upload your resume in Profile to attach it.", "no_resume");
  }

  const periodKey = await spend(userId, "email");
  await markEmailSending(userId, emailId, { toAddress: input.toAddress, subject: input.subject, body: input.body });
  try {
    await inngest.send(
      emailSendApproved.create({ emailId, userId, periodKey, attachResume: input.attachResume === true }, { id: `send-${emailId}-${Date.now()}` }),
    );
  } catch (err) {
    console.error("send not queued", err);
    const message = "Sending didn't start. Try again in a minute.";
    await markEmailFailed(userId, emailId, message);
    await refund(userId, periodKey);
    throw new HttpError(503, message, "not_queued");
  }
  return { queued: true };
}
