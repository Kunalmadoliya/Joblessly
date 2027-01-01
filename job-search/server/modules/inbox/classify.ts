import { and, eq, isNotNull, or, sql } from "drizzle-orm";
import { classifyMail, embed, aiEnabled, type MailVerdict } from "@/server/integrations/openai";
import { db } from "@/lib/db";
import { classificationFeedback, companies, emails, pipelineEntries, senderMemory } from "@/lib/db/schema";
import type { InboxItem } from "@/server/integrations/gmail-api";
import { takeInboxAiBudget } from "./inbox-ai-budget";
import { aiReplyAccepted, isAtsSender, isBulk, isJobBoard, looksJobRelated, REPLY_MIN_CONFIDENCE } from "./mail-signals";

export type Decision = {
  category: MailVerdict["category"];
  outcome: MailVerdict["outcome"];
  confidence: number;
  decidedBy: "gmail" | "thread" | "domain" | "memory" | "rules" | "ai";
  companyId: string | null;
  needsReview: boolean;
};

const REVIEW_BELOW = 0.75;

export async function decide(
  userId: string,
  m: InboxItem,
  readBody: () => Promise<string>,
): Promise<Decision> {
  const base = { companyId: null as string | null, needsReview: false };

  if (m.labelIds.includes("SPAM")) return { ...base, category: "noise", outcome: null, confidence: 1, decidedBy: "gmail" };

  const sent = await db.query.emails.findFirst({
    where: and(eq(emails.userId, userId), eq(emails.gmailThreadId, m.threadId)),
  });
  let companyId = sent?.companyId ?? null;
  let decidedBy: Decision["decidedBy"] = sent ? "thread" : "ai";
  const bulk = isBulk(m);
  const jobWords = looksJobRelated(m.subject, m.snippet);
  const ats = isAtsSender(m.fromDomain);

  if (!companyId && m.fromDomain && !bulk && jobWords) {
    const root = m.fromDomain.split(".").slice(-3).join(".");
    const [hit] = await db
      .select({ id: companies.id })
      .from(companies)
      .innerJoin(pipelineEntries, and(eq(pipelineEntries.companyId, companies.id), eq(pipelineEntries.userId, userId)))
      .where(sql`${companies.domain} = ${m.fromDomain} or ${companies.domain} = ${root} or ${m.fromDomain} like '%.' || ${companies.domain}`)
      .limit(1);
    if (hit) {
      companyId = hit.id;
      decidedBy = "domain";
    }
  }

  if (!companyId) {
    const mem = await db.query.senderMemory.findFirst({
      // A job site someone added also covers what comes before it, like news.site.com. Other corrections are for that exact sender.
      where: and(
        eq(senderMemory.userId, userId),
        or(eq(senderMemory.domain, m.fromDomain), and(eq(senderMemory.category, "job_alert"), sql`${m.fromDomain} like '%.' || ${senderMemory.domain}`)),
      ),
      orderBy: sql`length(${senderMemory.domain}) desc`,
    });
    if (mem && mem.category !== "company_reply") {
      return { ...base, category: mem.category, outcome: mem.outcome, confidence: 0.95, decidedBy: "memory" };
    }
  }

  if (!companyId) {
    if (isJobBoard(m.fromDomain)) return { ...base, category: "job_alert", outcome: null, confidence: 0.9, decidedBy: "rules" };
    if (!ats && bulk) return { ...base, category: "noise", outcome: null, confidence: 0.85, decidedBy: m.labelIds.some((l) => l.startsWith("CATEGORY_")) ? "gmail" : "rules" };
    if (!jobWords) return { ...base, category: "noise", outcome: null, confidence: 0.8, decidedBy: "rules" };
  }

  if (!aiEnabled() || !(await takeInboxAiBudget(userId))) {
    if (companyId) return { category: "company_reply", outcome: "other", confidence: REPLY_MIN_CONFIDENCE, decidedBy, companyId, needsReview: true };
    if (ats) return { ...base, category: "company_reply", outcome: "other", confidence: REPLY_MIN_CONFIDENCE, decidedBy: "rules", needsReview: true };
    return { ...base, category: "unknown", outcome: null, confidence: 0.3, decidedBy: "rules", needsReview: true };
  }

  const body = await readBody().catch(() => m.snippet);
  const text = `From: ${m.from}\nSubject: ${m.subject}\n${body}`;
  const examples = await similarCorrections(userId, text);
  const company = companyId ? await db.query.companies.findFirst({ where: eq(companies.id, companyId) }) : null;
  const v = await classifyMail({ from: m.from, subject: m.subject, snippet: body, knownCompany: company?.name ?? null, examples });

  const category = companyId ? "company_reply" : v.category === "company_reply" && !aiReplyAccepted(v.confidence, { companyId, ats }) ? "unknown" : v.category;
  const confidence = companyId ? Math.max(v.confidence, 0.8) : v.confidence;
  return {
    category,
    outcome: category === "company_reply" ? (v.outcome ?? "other") : null,
    confidence,
    decidedBy: companyId ? decidedBy : "ai",
    companyId,
    needsReview: confidence < REVIEW_BELOW,
  };
}

async function similarCorrections(userId: string, text: string) {
  const vec = await embed(text).catch(() => null);
  if (!vec) return [];
  const literal = `[${vec.join(",")}]`;
  return db
    .select({ text: classificationFeedback.text, category: classificationFeedback.category, outcome: classificationFeedback.outcome })
    .from(classificationFeedback)
    .where(and(eq(classificationFeedback.userId, userId), isNotNull(classificationFeedback.embedding)))
    .orderBy(sql`${classificationFeedback.embedding} <=> ${literal}::vector`)
    .limit(4);
}

export async function learnFromCorrection(
  userId: string,
  msg: { fromDomain: string; from: string; subject: string; snippet: string },
  category: Decision["category"],
  outcome: Decision["outcome"],
) {
  await db
    .insert(senderMemory)
    .values({ userId, domain: msg.fromDomain, category, outcome })
    .onConflictDoUpdate({ target: [senderMemory.userId, senderMemory.domain], set: { category, outcome, updatedAt: new Date() } });
  const text = `From: ${msg.from}\nSubject: ${msg.subject}\n${msg.snippet}`;
  const embedding = await embed(text).catch(() => null);
  await db.insert(classificationFeedback).values({ userId, text: text.slice(0, 2000), category, outcome, embedding });
}
