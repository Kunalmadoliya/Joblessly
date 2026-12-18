import { findLatestParsedResume } from "@/server/modules/resume/resume.repository";
import { findProfile, upsertProfile, type ProfileFields } from "./profile.repository";

export async function getProfile(userId: string) {
  const [p, file] = await Promise.all([findProfile(userId), findLatestParsedResume(userId)]);
  return {
    headline: p?.headline ?? "",
    resumeText: p?.resumeText ?? "",
    targetRoles: p?.targetRoles ?? "",
    signature: p?.signature ?? "",
    followUpDays: p?.followUpDays ?? 5,
    updatedAt: p?.updatedAt?.toISOString() ?? null,
    resumeFile: file ? { name: file.fileName, size: file.sizeBytes, uploadedAt: file.createdAt.toISOString() } : null,
  };
}

export async function updateProfile(userId: string, input: Partial<ProfileFields>) {
  await upsertProfile(userId, input);
}

/**
 * Save new resume text. Headline, roles and signature are filled from the resume
 * only where the user left them empty, so their own edits are never overwritten.
 */
/**
 * Put a checked resume on the profile. With fields read from it, they replace the old ones,
 * so a second resume never leaves details from the first behind. Without them (AI off),
 * only the resume text changes.
 */
export async function applyResumeToProfile(userId: string, resumeText: string, fields?: { headline: string; targetRoles: string; signature: string }) {
  await upsertProfile(userId, fields ? { resumeText, headline: fields.headline, targetRoles: fields.targetRoles, signature: fields.signature } : { resumeText });
}
