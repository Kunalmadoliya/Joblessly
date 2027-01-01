import { and, desc, eq, exists, gte, inArray, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, emails, inboxMessages, jobAlertSources } from "@/lib/db/schema";
import { REPLY_MIN_CONFIDENCE } from "./mail-signals";

export type InboxFilter = "replies" | "alerts";

export async function listInbox(userId: string, filter: InboxFilter) {
  const where = {
    replies: and(
      eq(inboxMessages.userId, userId),
      eq(inboxMessages.category, "company_reply"),
      or(inArray(inboxMessages.decidedBy, ["thread", "user"]), gte(inboxMessages.confidence, REPLY_MIN_CONFIDENCE)),
    ),
    alerts: and(eq(inboxMessages.userId, userId), eq(inboxMessages.category, "job_alert")),
  }[filter];
  const read = db
    .select({ one: sql`1` })
    .from(jobAlertSources)
    .where(and(eq(jobAlertSources.userId, inboxMessages.userId), eq(jobAlertSources.gmailMessageId, inboxMessages.gmailMessageId)));
  return db
    .select({
      id: inboxMessages.id,
      /** A job alert from this week that nobody has opened yet. Opening one saves its jobs. */
      isNew: sql<boolean>`${inboxMessages.category} = 'job_alert' and ${inboxMessages.receivedAt} > now() - interval '7 days' and not ${exists(read)}`,
      fromDomain: inboxMessages.fromDomain,
      messageId: inboxMessages.gmailMessageId,
      fromAddress: inboxMessages.fromAddress,
      threadId: inboxMessages.gmailThreadId,
      subject: inboxMessages.subject,
      snippet: inboxMessages.snippet,
      receivedAt: inboxMessages.receivedAt,
      category: inboxMessages.category,
      outcome: inboxMessages.outcome,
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

export async function listSent(userId: string) {
  const replied = db
    .select({ one: sql`1` })
    .from(inboxMessages)
    .where(and(eq(inboxMessages.userId, userId), eq(inboxMessages.gmailThreadId, emails.gmailThreadId), eq(inboxMessages.category, "company_reply")));
  return db
    .select({
      id: emails.id,
      toAddress: emails.toAddress,
      subject: emails.subject,
      snippet: sql<string>`left(${emails.body}, 200)`,
      sentAt: emails.sentAt,
      threadId: emails.gmailThreadId,
      kind: emails.kind,
      bounced: sql<boolean>`${emails.bouncedAt} is not null`,
      replied: exists(replied).mapWith(Boolean),
      companyName: sql<string>`coalesce(${companies.name}, ${emails.toAddress})`,
      companyId: emails.companyId,
    })
    .from(emails)
    .leftJoin(companies, eq(companies.id, emails.companyId))
    .where(and(eq(emails.userId, userId), eq(emails.status, "sent")))
    .orderBy(desc(emails.sentAt))
    .limit(100);
}
export type SentRow = Awaited<ReturnType<typeof listSent>>[number];
