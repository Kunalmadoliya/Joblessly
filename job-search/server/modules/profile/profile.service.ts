import { findLatestParsedResume } from "@/server/modules/resume/resume.repository";
import { findUserName } from "@/server/modules/emails/emails.repository";
import { findProfile, renameUser, upsertProfile, type ProfileFields } from "./profile.repository";

export async function getProfile(userId: string) {
  const [p, file, name] = await Promise.all([findProfile(userId), findLatestParsedResume(userId), findUserName(userId)]);
  return {
    name,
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

export async function updateProfile(userId: string, { name, ...input }: Partial<ProfileFields> & { name?: string }) {
  if (name) await renameUser(userId, name);
  await upsertProfile(userId, input);
}

export type ResumeFields = Pick<ProfileFields, "headline" | "targetRoles" | "signature" | "phone" | "city" | "currentRole" | "portfolioUrl" | "skills" | "candidateType">;

const httpsOnly = (url: string | undefined) => (url && /^https:\/\/\S+$/i.test(url.trim()) ? url.trim() : "");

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
