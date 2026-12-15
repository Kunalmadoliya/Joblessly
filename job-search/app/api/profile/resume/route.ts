import { aiEnabled, profileFromResume } from "@/lib/ai";
import { authed, HttpError } from "@/lib/api";
import { refund } from "@/lib/billing/quota";
import { spend } from "@/lib/billing/spend";
import { forgetSource, remember } from "@/lib/memory";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { rateLimit } from "@/lib/ratelimit";
import { RESUME_MAX_BYTES, resumeToText } from "@/lib/resume";

export const maxDuration = 60;

export const POST = authed(async ({ user, req }) => {
  await rateLimit(`resume:${user.id}`, 10, 3600, "resume uploads an hour");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose your resume file.");
  if (file.size > RESUME_MAX_BYTES) throw new HttpError(413, "The file is over 5 MB.");

  let resumeText: string;
  try {
    resumeText = await resumeToText(file);
  } catch (err) {
    throw new HttpError(400, err instanceof Error ? err.message : "Couldn't read that file.");
  }
  const saveProfile = async (fields: { headline?: string; targetRoles?: string; signature?: string }) => {
    const cur = await db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, user.id) });
    const set = {
      resumeText,
      headline: cur?.headline || fields.headline || "",
      targetRoles: cur?.targetRoles || fields.targetRoles || "",
      signature: cur?.signature || fields.signature || "",
    };
    await db.insert(userProfiles).values({ userId: user.id, ...set }).onConflictDoUpdate({ target: userProfiles.userId, set });
  };
  if (!aiEnabled()) {
    await saveProfile({});
    return { resumeText, headline: "", targetRoles: "", signature: "", facts: 0 };
  }

  const credit = await spend(user.id, "ai");
  const profile = await profileFromResume(resumeText).catch(async () => {
    await refund(user.id, credit);
    throw new HttpError(502, "AI couldn't read the resume right now. Your resume text is filled in; try again for the rest.");
  });
  await saveProfile(profile);
  await forgetSource(user.id, "resume");
  const facts = await remember(user.id, profile.facts.map((content) => ({ content, source: "resume" as const }))).catch(() => 0);
  return { resumeText, headline: profile.headline, targetRoles: profile.targetRoles, signature: profile.signature, facts };
});
