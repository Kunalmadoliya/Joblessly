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
    phone: p?.phone ?? "",
    city: p?.city ?? "",
    currentRole: p?.currentRole ?? "",
    portfolioUrl: p?.portfolioUrl ?? "",
    skills: p?.skills ?? "",
    candidateType: p?.candidateType ?? "",
    updatedAt: p?.updatedAt?.toISOString() ?? null,
    resumeFile: file ? { name: file.fileName, size: file.sizeBytes, uploadedAt: file.createdAt.toISOString() } : null,
  };
}

export async function updateProfile(userId: string, input: Partial<ProfileFields>) {
  await upsertProfile(userId, input);
}

/** The fields a resume scan fills in. */
export type ResumeFields = Pick<ProfileFields, "headline" | "targetRoles" | "signature" | "phone" | "city" | "currentRole" | "portfolioUrl" | "skills" | "candidateType">;

/** Only https links are kept: the email prompt sends this link as is. */
const httpsOnly = (url: string | undefined) => (url && /^https:\/\/\S+$/i.test(url.trim()) ? url.trim() : "");

/**
 * Put a checked resume on the profile. With fields read from it, they replace the old ones,
 * so a second resume never leaves details from the first behind. Without them (AI off),
 * only the resume text changes.
 */
export async function applyResumeToProfile(userId: string, resumeText: string, fields?: ResumeFields) {
  if (!fields) {
    await upsertProfile(userId, { resumeText });
    return;
  }
  await upsertProfile(userId, {
    resumeText,
    headline: fields.headline,
    targetRoles: fields.targetRoles,
    signature: fields.signature,
    phone: fields.phone ?? "",
    city: fields.city ?? "",
    currentRole: fields.currentRole ?? "",
    portfolioUrl: httpsOnly(fields.portfolioUrl),
    skills: fields.skills ?? "",
    candidateType: fields.candidateType ?? "",
  });
}
