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
export async function applyResumeToProfile(
  userId: string,
  resumeText: string,
  fields: { headline?: string; targetRoles?: string; signature?: string } = {},
) {
  const cur = await findProfile(userId);
  await upsertProfile(userId, {
    resumeText,
    headline: cur?.headline || fields.headline || "",
    targetRoles: cur?.targetRoles || fields.targetRoles || "",
    signature: cur?.signature || fields.signature || "",
  });
}
