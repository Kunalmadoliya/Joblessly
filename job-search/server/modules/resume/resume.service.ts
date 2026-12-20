import "server-only";
import { aiEnabled, classifyDocument, profileFromResume, type ResumeProfile } from "@/server/integrations/openai";
import { HttpError } from "@/lib/api";
import { commit, ensureCredits, refund, reserve } from "@/server/modules/billing/billing.service";
import { forgetSource, remember } from "@/server/modules/memory/memory.service";
import { rateLimit } from "@/server/cache/rate-limit";
import { inngest } from "@/server/inngest/client";
import { resumeUploaded } from "@/server/inngest/events";
import {
  deleteFile,
  deleteFolder,
  downloadFile,
  getFile,
  IMAGEKIT_UPLOAD_URL,
  imagekitEnabled,
  listFolder,
  uploadSignature,
} from "@/server/integrations/imagekit";
import { applyResumeToProfile } from "@/server/modules/profile/profile.service";
import {
  createResume,
  deleteResumeRow,
  deleteStaleUploads,
  findFailedWithFiles,
  findRecentResumeOutcomes,
  findResume,
  findStuckParsing,
  findUsersWithStaleUploads,
  listOlderStoredResumes,
  listStoredFileIds,
  transitionResume,
  updateResume,
  type ResumeRow,
} from "./resume.repository";
import { RESUME_MAX_BYTES, type UploadRequestInput } from "./resume.schemas";
import { decideGate, GATE, inCooldown, profileLooksReal, scoreResumeText, type Classification } from "./resume-gate";
import { InvalidResumeFile, NoResumeText, readResumeFile, UnreadableResume } from "./resume-text";

const AI_FAILED = "AI couldn't read the resume right now. Your resume text is filled in; try again for the rest.";
const GENERIC_FAILED = "We couldn't read that file. Try again.";
const NO_DETAILS =
  "We read the file but found too few resume details (name, contact, education, experience or skills). Check it's your resume, or fill in your profile yourself.";
const NO_SCANS_LEFT = "You've used all your resume scans. Pick a plan for more, or fill in your profile yourself.";

const folderFor = (userId: string) => `/resumes/${userId}/`;

// ---- Step 1 (API): the browser asks to upload -------------------------------

/** Create a resume row and return what the browser needs to upload the file straight to ImageKit. */
export async function requestUpload(userId: string, input: UploadRequestInput) {
  if (!imagekitEnabled()) throw new HttpError(503, "Resume upload isn't set up yet. Paste your resume as text below.", "storage_unavailable");
  await rateLimit(`resume:${userId}`, 10, 3600, "resume uploads an hour");
  if (inCooldown(await findRecentResumeOutcomes(userId, GATE.rejectionsForCooldown), new Date())) {
    throw new HttpError(429, "Your last 3 files weren't resumes. Try again in 15 minutes, with your resume as a PDF or Word file.", "resume_cooldown");
  }
  const row = await createResume(userId, { fileName: input.fileName, mime: input.mime, sizeBytes: input.size });
  return {
    resumeId: row.id,
    upload: {
      url: IMAGEKIT_UPLOAD_URL,
      fields: {
        ...uploadSignature(),
        fileName: input.fileName,
        folder: folderFor(userId),
        isPrivateFile: "true",
        useUniqueFileName: "true",
      },
    },
  };
}

// ---- Step 2 (API): the browser says the upload finished ---------------------

/**
 * Check the uploaded file really is this user's private file and start the resume gate in
 * the background. No credit is taken here: a resume scan is reserved only once the gate
 * passes and extraction starts. Calling it twice does nothing the second time.
 */
export async function confirmUpload(userId: string, resumeId: string, fileId: string) {
  const row = await findResume(userId, resumeId);
  if (!row) throw new HttpError(404, "That upload doesn't exist.");
  if (row.status !== "awaiting_upload") return toStatus(row);

  const file = await getFile(fileId);
  const problem = !file
    ? "The upload didn't reach storage. Try again."
    : !file.filePath.startsWith(folderFor(userId)) || !file.isPrivate
      ? "That upload can't be used. Try again."
      : file.size > RESUME_MAX_BYTES
        ? "The file is over 5 MB."
        : null;
  if (problem) {
    // Only delete a file we know sits in this user's folder.
    if (file?.filePath.startsWith(folderFor(userId))) await deleteFile(fileId).catch(() => undefined);
    await updateResume(userId, resumeId, { status: "invalid_file", error: problem });
    throw new HttpError(400, problem, "invalid_upload");
  }

  // Say so now if there are no scans left, rather than after the gate has run.
  if (aiEnabled()) await ensureCredits(userId, "resume_scan");
  const claimed = await transitionResume(userId, resumeId, "awaiting_upload", {
    status: "checking",
    imagekitFileId: fileId,
    filePath: file!.filePath,
    sizeBytes: file!.size,
  });
  if (!claimed) {
    const current = await findResume(userId, resumeId);
    if (!current) throw new HttpError(404, "That upload doesn't exist.");
    return toStatus(current);
  }

  await inngest.send(resumeUploaded.create({ resumeId, userId }, { id: `resume-${resumeId}` }));
  return toStatus(claimed);
}

/**
 * The gate wasn't sure the file is a resume, and the user says it is. Allowed once per upload.
 * Runs the gate again with the override, which then lets it through (ID documents never pass).
 */
export async function confirmOverride(userId: string, resumeId: string) {
  const row = await findResume(userId, resumeId);
  if (!row) throw new HttpError(404, "That upload doesn't exist.");
  if (row.status !== "needs_confirmation") throw new HttpError(409, "This file doesn't need confirming.", "not_awaiting_confirmation");
  if (row.overrideUsed) throw new HttpError(409, "You've already confirmed this file once. Upload it again to retry.", "override_used");
  if (!row.filePath) throw new HttpError(410, "This upload has expired. Upload your resume again.", "upload_expired");
  if (aiEnabled()) await ensureCredits(userId, "resume_scan");

  const claimed = await transitionResume(userId, resumeId, "needs_confirmation", { status: "checking", overrideUsed: true, error: null });
  if (!claimed) throw new HttpError(409, "This file doesn't need confirming.", "not_awaiting_confirmation");
  await inngest.send(resumeUploaded.create({ resumeId, userId }, { id: `resume-${resumeId}-override` }));
  return toStatus(claimed);
}

// ---- Step 3 (API): the browser checks progress ------------------------------

export async function getResumeStatus(userId: string, resumeId: string) {
  const row = await findResume(userId, resumeId);
  if (!row) throw new HttpError(404, "That upload doesn't exist.");
  return toStatus(row);
}

function toStatus(row: ResumeRow) {
  return {
    id: row.id,
    status: row.status,
    error: row.error,
    docType: row.docType,
    canConfirm: row.status === "needs_confirmation" && !row.overrideUsed,
    result:
      row.status === "parsed"
        ? {
            resumeText: row.rawText ?? "",
            headline: row.parsed?.headline ?? "",
            targetRoles: row.parsed?.targetRoles ?? "",
            signature: row.parsed?.signature ?? "",
            facts: row.parsed?.facts ?? 0,
          }
        : null,
  };
}

// ---- Background steps (called by the parse-resume Inngest function) --------

type Rejection = "invalid_file" | "no_text" | "not_resume";

/** Reject an upload: delete the stored file and its text at once, keep only what the gate decided. */
async function rejectResume(userId: string, row: ResumeRow, status: Rejection, error: string, gate: { docType?: string; confidence?: number; reason?: string } = {}) {
  if (row.imagekitFileId) await deleteFile(row.imagekitFileId).catch(() => undefined);
  await updateResume(userId, row.id, {
    status,
    error,
    rawText: null,
    imagekitFileId: null,
    filePath: null,
    docType: gate.docType ?? null,
    gateConfidence: gate.confidence ?? null,
    gateReason: gate.reason ?? null,
  });
}

export type GateResult = "extract" | "rejected" | "needs_confirmation" | "skipped";

/**
 * The resume gate: file checks, text, a rule-based score, then a cheap AI classifier.
 * Only a file that passes moves to "parsing", with a resume scan reserved. Uses no credit itself.
 * Safe to repeat: it acts only on a resume in "checking".
 */
export async function runResumeGate(userId: string, resumeId: string): Promise<GateResult> {
  const row = await findResume(userId, resumeId);
  if (!row || row.status !== "checking" || !row.filePath) return "skipped";

  let text: string;
  try {
    ({ text } = await readResumeFile(await downloadFile(row.filePath), row.fileName));
  } catch (err) {
    if (err instanceof InvalidResumeFile) await rejectResume(userId, row, "invalid_file", err.message);
    else if (err instanceof NoResumeText) await rejectResume(userId, row, "no_text", err.message);
    else throw err;
    return "rejected";
  }

  const heuristic = scoreResumeText(text);
  const classification: Classification | null = aiEnabled() ? await classifyDocument(text.slice(0, 2000), heuristic.headings) : null;
  const outcome = decideGate(heuristic, classification, row.overrideUsed);
  const gate = { docType: classification?.document_type ?? (heuristic.looksLikeId ? "id_document" : undefined), confidence: classification?.confidence, reason: classification?.reason };
  // Only the type and confidence are logged, never the document's content.
  console.info("resume-gate", { outcome: outcome.kind, docType: gate.docType ?? null, confidence: gate.confidence ?? null });

  if (outcome.kind === "id_document") {
    await rejectResume(userId, row, "not_resume", outcome.message, { ...gate, docType: "id_document" });
    return "rejected";
  }
  if (outcome.kind === "not_resume") {
    await rejectResume(userId, row, "not_resume", outcome.message, { ...gate, docType: outcome.docType });
    return "rejected";
  }
  if (outcome.kind === "needs_confirmation") {
    await updateResume(userId, resumeId, {
      status: "needs_confirmation",
      error: outcome.message,
      docType: outcome.docType,
      gateConfidence: gate.confidence ?? null,
      gateReason: gate.reason ?? null,
    });
    return "needs_confirmation";
  }

  // Passed: reserve one resume scan, then extraction may start.
  const creditKey = aiEnabled() ? await reserve(userId, "resume_scan") : null;
  if (aiEnabled() && !creditKey) {
    await updateResume(userId, resumeId, { status: "failed", error: NO_SCANS_LEFT });
    return "rejected";
  }
  const moved = await transitionResume(userId, resumeId, "checking", {
    status: "parsing",
    rawText: text,
    creditKey,
    error: null,
    docType: gate.docType ?? "resume",
    gateConfidence: gate.confidence ?? null,
    gateReason: gate.reason ?? null,
  });
  if (!moved) {
    if (creditKey) await refund(userId, creditKey);
    return "skipped";
  }
  return "extract";
}

/** Whether the AI's reading of the file has enough of a resume in it: 2 of name, contact, education, experience or projects, skills. */
function readLikeAResume(profile: ResumeProfile, rawText: string) {
  return (
    profile.isResume &&
    profileLooksReal({
      name: profile.name,
      hasContact: profile.phone.trim() !== "" || /[\w.+-]+@[\w-]+\.[\w.]+/.test(rawText),
      education: profile.education,
      hasExperienceOrProjects: profile.currentRole.trim() !== "" || profile.facts.length >= 2,
      skills: profile.skills,
    })
  );
}

/** Turn the text into the profile and memory facts. Runs only after the gate. Safe to repeat. */
export async function buildProfileFromResume(userId: string, resumeId: string) {
  const row = await findResume(userId, resumeId);
  if (!row || row.status !== "parsing" || !row.rawText) return;

  if (!aiEnabled()) {
    await applyResumeToProfile(userId, row.rawText);
    await updateResume(userId, resumeId, { status: "parsed", parsed: { headline: "", targetRoles: "", signature: "", facts: 0 } });
    return;
  }

  const profile = await profileFromResume(row.rawText);
  if (!readLikeAResume(profile, row.rawText)) {
    // The scan didn't produce a profile, so it isn't charged.
    if (row.creditKey) await refund(userId, row.creditKey).catch(() => undefined);
    if (!row.overrideUsed) {
      await updateResume(userId, resumeId, { status: "needs_confirmation", error: NO_DETAILS, creditKey: null });
    } else {
      if (row.imagekitFileId) await deleteFile(row.imagekitFileId).catch(() => undefined);
      await updateResume(userId, resumeId, { status: "failed", error: NO_DETAILS, creditKey: null, rawText: null, imagekitFileId: null, filePath: null });
    }
    return;
  }

  // A new resume replaces what the last one filled in, so details from two resumes never mix.
  await applyResumeToProfile(userId, row.rawText, profile);
  await forgetSource(userId, "resume");
  const facts = await remember(userId, profile.facts.map((content) => ({ content, source: "resume" as const }))).catch(() => 0);
  await updateResume(userId, resumeId, {
    status: "parsed",
    parsed: { headline: profile.headline, targetRoles: profile.targetRoles, signature: profile.signature, facts },
  });
  await commit(userId, row.creditKey);
}

/** Keep only the newest resume file: delete older ones from storage. */
export async function removeOlderResumes(userId: string, keepId: string) {
  for (const old of await listOlderStoredResumes(userId, keepId)) {
    await deleteFile(old.imagekitFileId);
    await deleteResumeRow(userId, old.id);
  }
}

/** Called once, after the last retry fails. `userMessage` is set when the error is safe to show. */
export async function failResumeParse(userId: string, resumeId: string, userMessage?: string) {
  const row = await findResume(userId, resumeId);
  if (!row || (row.status !== "parsing" && row.status !== "checking")) return;
  const error = userMessage ?? (row.rawText ? AI_FAILED : GENERIC_FAILED);
  await updateResume(userId, resumeId, { status: "failed", error });
  if (row.creditKey) await refund(userId, row.creditKey).catch(() => undefined);
}

// ---- Storage cleanup (hourly, and when an account is deleted) ---------------

const HOUR = 60 * 60_000;
/** An upload not confirmed within this long is abandoned. The upload signature lasts 10 minutes. */
const UPLOAD_TIMEOUT = HOUR;
/** Parsing retries finish well within this; a resume still "parsing" after it lost its job. */
const PARSE_TIMEOUT = 6 * HOUR;
/** A failed or never-confirmed resume keeps its file this long, then the file and its text are deleted. */
const FAILED_FILE_TTL = 24 * HOUR;

/**
 * Remove what upload and parsing leave behind:
 * - uploads started but never confirmed, and any file they put in storage;
 * - resumes stuck in "parsing" (marked failed, credit refunded);
 * - files of failed resumes after a day.
 */
export async function cleanUpResumeStorage(now = new Date()) {
  const result = { staleUploads: 0, strayFiles: 0, stuckParsing: 0, failedFiles: 0 };
  if (!imagekitEnabled()) return result;

  const uploadCutoff = new Date(now.getTime() - UPLOAD_TIMEOUT);
  for (const userId of await findUsersWithStaleUploads(uploadCutoff)) {
    result.staleUploads += await deleteStaleUploads(userId, uploadCutoff);
    result.strayFiles += await deleteStrayFiles(userId, uploadCutoff);
  }

  for (const r of await findStuckParsing(new Date(now.getTime() - PARSE_TIMEOUT))) {
    await failResumeParse(r.userId, r.id);
    result.stuckParsing++;
  }

  for (const r of await findFailedWithFiles(new Date(now.getTime() - FAILED_FILE_TTL))) {
    await deleteFile(r.fileId);
    await updateResume(r.userId, r.id, { imagekitFileId: null, filePath: null, rawText: null });
    result.failedFiles++;
  }
  return result;
}

/** Delete files in the user's folder that no resume points at, if older than `before`. */
async function deleteStrayFiles(userId: string, before: Date) {
  const kept = await listStoredFileIds(userId);
  let deleted = 0;
  for (const f of await listFolder(folderFor(userId))) {
    if (kept.has(f.fileId) || f.createdAt >= before) continue;
    await deleteFile(f.fileId);
    deleted++;
  }
  return deleted;
}

/** Delete every resume file a user has in storage. Used after the account is deleted. */
export async function purgeResumeFiles(userId: string) {
  if (!imagekitEnabled()) return;
  await deleteFolder(folderFor(userId));
}

export { UnreadableResume };
