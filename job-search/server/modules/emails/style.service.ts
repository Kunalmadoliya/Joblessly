import "server-only";
import { createHash } from "node:crypto";
import { HttpError } from "@/lib/api";
import { isAdminUser } from "@/lib/admins";
import { PLANS } from "@/lib/billing/plans";
import { EMAIL_TEMPLATES, readStyle, templatesFor, type EmailStyle, type TemplateId } from "@/lib/email-style";
import { describeWritingStyle } from "@/server/integrations/openai";
import { currentPlan } from "@/server/modules/billing/billing.service";
import { findProfile, upsertProfile, type ProfileRow } from "@/server/modules/profile/profile.repository";
import { findUserName, recentSentEmails } from "./emails.repository";
import { cleanNotes, isOwnWriting, maskEmail } from "./style-learn";

const SENT_TO_CHECK = 50;
const EMAILS_TO_READ = 5;

async function allowedTemplates(userId: string): Promise<TemplateId[]> {
  const [{ plan }, admin] = await Promise.all([currentPlan(userId), isAdminUser(userId)]);
  return templatesFor(admin ? "power" : plan);
}

const ownEmails = async (userId: string) => (await recentSentEmails(userId, SENT_TO_CHECK)).filter(isOwnWriting);

export async function getWritingStyle(userId: string) {
  const [profile, allowed, own] = await Promise.all([findProfile(userId), allowedTemplates(userId), ownEmails(userId)]);
  const style = readStyle(profile?.emailStyle);
  return { style, allowed, ownEmails: own.length, notes: style.learnFromSent || style.sample ? (profile?.styleLearned?.notes ?? []) : [] };
}
export type WritingStyleView = Awaited<ReturnType<typeof getWritingStyle>>;

export async function saveWritingStyle(userId: string, style: EmailStyle) {
  const [profile, allowed] = await Promise.all([findProfile(userId), allowedTemplates(userId)]);
  const changed = readStyle(profile?.emailStyle).template !== style.template;
  // Someone whose pass ended can still save everything else with the template they had.
  if (changed && !allowed.includes(style.template)) {
    const t = EMAIL_TEMPLATES[style.template];
    throw new HttpError(402, `The ${t.name} template comes with the ${PLANS[t.plan].name} plan and up.`, "feature_locked");
  }
  await upsertProfile(userId, { emailStyle: style });
}

export type DraftStyle = { style: EmailStyle; notes: string[]; otherCompanies: string[] };

/** The style for the next draft. Learning never blocks a draft: if it fails, the draft goes on without it. */
export async function styleForDraft(userId: string, profile: ProfileRow | null): Promise<DraftStyle> {
  const saved = readStyle(profile?.emailStyle);
  const style = (await allowedTemplates(userId)).includes(saved.template) ? saved : { ...saved, template: "simple" as const };
  try {
    return { style, ...(await learn(userId, profile, style)) };
  } catch (err) {
    console.error("writing style not learned", err instanceof Error ? err.message : "unknown error");
    return { style, notes: [], otherCompanies: [] };
  }
}

async function learn(userId: string, profile: ProfileRow | null, style: EmailStyle) {
  const own = style.learnFromSent ? (await ownEmails(userId)).slice(0, EMAILS_TO_READ) : [];
  const companies = [...new Set(own.flatMap((e) => (e.companyName ? [e.companyName] : [])))];
  const texts = [...(style.sample ? [style.sample] : []), ...own.map((e) => e.body)];
  if (!texts.length) return { notes: [], otherCompanies: [] };

  const key = createHash("sha256").update(JSON.stringify([style.sample, own.map((e) => e.id)])).digest("hex").slice(0, 32);
  if (profile?.styleLearned?.key === key) return { notes: profile.styleLearned.notes, otherCompanies: companies };

  const name = await findUserName(userId);
  const masked = texts.map((t) => maskEmail(t, companies, name).slice(0, 3000));
  const notes = cleanNotes(await describeWritingStyle(masked), texts, companies);
  await upsertProfile(userId, { styleLearned: { key, notes, emails: own.length } });
  return { notes, otherCompanies: companies };
}
