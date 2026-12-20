import "server-only";
import { aiEnabled, profileFromResume } from "@/server/integrations/openai";
import { HttpError } from "@/lib/api";
import { commit, refund, spend } from "@/server/modules/billing/billing.service";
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
import { looksLikeResume, NOT_A_RESUME, resumeToText, UnreadableResume } from "./resume-text";

const AI_FAILED = "AI couldn't read the resume right now. Your resume text is filled in; try again for the rest.";
const GENERIC_FAILED = "We couldn't read that file. Try again.";

const folderFor = (userId: string) => `/resumes/${userId}/`;

// ---- Step 1 (API): the browser asks to upload -------------------------------

/** Create a resume row and return what the browser needs to upload the file straight to ImageKit. */
export async function requestUpload(userId: string, input: UploadRequestInput) {
  if (!imagekitEnabled()) throw new HttpError(503, "Resume upload isn't set up yet. Paste your resume as text below.", "storage_unavailable");
  await rateLimit(`resume:${userId}`, 10, 3600, "resume uploads an hour");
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
 * Check the uploaded file really is this user's private resume, take 1 resume scan,
 * and start parsing in the background. Calling it twice does nothing the second time.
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
    await updateResume(userId, resumeId, { status: "failed", error: problem });
    throw new HttpError(400, problem, "invalid_upload");
  }

  const creditKey = aiEnabled() ? await spend(userId, "resume_scan") : null;
  const claimed = await transitionResume(userId, resumeId, "awaiting_upload", {
    status: "parsing",
    imagekitFileId: fileId,
    filePath: file!.filePath,
    sizeBytes: file!.size,
    creditKey,
  });
  if (!claimed) {
    // Another request confirmed it first; give this credit back.
    if (creditKey) await refund(userId, creditKey);
    const current = await findResume(userId, resumeId);
    if (!current) throw new HttpError(404, "That upload doesn't exist.");
    return toStatus(current);
  }

  await inngest.send(resumeUploaded.create({ resumeId, userId }, { id: `resume-${resumeId}` }));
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

/** Download the file and read its text into the profile. Safe to repeat. */
export async function extractResumeText(userId: string, resumeId: string) {
  const row = await findResume(userId, resumeId);
  if (!row || row.status !== "parsing" || !row.filePath) return;
  const bytes = await downloadFile(row.filePath);
  const text = await resumeToText(bytes, row.fileName);
  if (!looksLikeResume(text)) throw new UnreadableResume(NOT_A_RESUME);
  // Kept on the resume only: the profile changes once the whole file has passed its checks.
  await updateResume(userId, resumeId, { rawText: text });
}

/** Turn the text into headline, roles, signature and memory facts. Safe to repeat. */
export async function buildProfileFromResume(userId: string, resumeId: string) {
  const row = await findResume(userId, resumeId);
  if (!row || row.status !== "parsing" || !row.rawText) return;

  if (!aiEnabled()) {
    await applyResumeToProfile(userId, row.rawText);
    await updateResume(userId, resumeId, { status: "parsed", parsed: { headline: "", targetRoles: "", signature: "", facts: 0 } });
    return;
  }

  const profile = await profileFromResume(row.rawText);
  if (!profile.isResume) throw new UnreadableResume(NOT_A_RESUME);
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
  if (!row || row.status !== "parsing") return;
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
/** A failed resume keeps its file this long, then the file is deleted. */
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
    await updateResume(r.userId, r.id, { imagekitFileId: null, filePath: null });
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
