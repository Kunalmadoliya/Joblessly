import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { companies, contacts, inboxMessages, pipelineEntries } from "./db/schema";

export async function listPipeline(userId: string) {
  const rows = await db
    .select({
      id: pipelineEntries.id,
      status: pipelineEntries.status,
      notes: pipelineEntries.notes,
      nextFollowUpAt: pipelineEntries.nextFollowUpAt,
      updatedAt: pipelineEntries.updatedAt,
      company: { id: companies.id, name: companies.name, domain: companies.domain, industry: companies.industry, crawlStatus: companies.crawlStatus },
      contact: { id: contacts.id, kind: contacts.kind, value: contacts.value, label: contacts.label },
    })
    .from(pipelineEntries)
    .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
    .leftJoin(contacts, eq(contacts.id, pipelineEntries.contactId))
    .where(eq(pipelineEntries.userId, userId))
    .orderBy(desc(pipelineEntries.updatedAt));
  return rows;
}
export type PipelineRow = Awaited<ReturnType<typeof listPipeline>>[number];

// Moved to server/modules/companies. Re-exported so frontend type imports keep working.
export type { CompanyDetail, JobRow } from "@/server/modules/companies/companies.service";

export async function listInbox(userId: string, filter: "replies" | "review" | "alerts" | "archived" | "all") {
  const where = {
    replies: and(eq(inboxMessages.userId, userId), eq(inboxMessages.category, "company_reply")),
    review: and(eq(inboxMessages.userId, userId), eq(inboxMessages.needsReview, true)),
    alerts: and(eq(inboxMessages.userId, userId), eq(inboxMessages.category, "job_alert")),
    archived: and(eq(inboxMessages.userId, userId), inArray(inboxMessages.category, ["noise"])),
    all: eq(inboxMessages.userId, userId),
  }[filter];
  return db
    .select({
      id: inboxMessages.id,
      fromAddress: inboxMessages.fromAddress,
      threadId: inboxMessages.gmailThreadId,
      subject: inboxMessages.subject,
      snippet: inboxMessages.snippet,
      receivedAt: inboxMessages.receivedAt,
      category: inboxMessages.category,
      outcome: inboxMessages.outcome,
      confidence: inboxMessages.confidence,
      decidedBy: inboxMessages.decidedBy,
      needsReview: inboxMessages.needsReview,
      archived: inboxMessages.archived,
      companyName: companies.name,
      companyId: inboxMessages.companyId,
    })
    .from(inboxMessages)
    .leftJoin(companies, eq(companies.id, inboxMessages.companyId))
    .where(where)
    .orderBy(desc(inboxMessages.receivedAt))
    .limit(100);
}
export type InboxRow = Awaited<ReturnType<typeof listInbox>>[number];
