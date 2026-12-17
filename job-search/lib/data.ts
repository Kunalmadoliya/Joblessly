import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { companies, inboxMessages } from "./db/schema";

// Moved to server/modules/pipeline. Re-exported so frontend type imports keep working.
export type { PipelineRow } from "@/server/modules/pipeline/pipeline.service";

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
