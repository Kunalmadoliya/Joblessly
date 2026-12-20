import { and, desc, eq, gte, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { contactOutreachLog, contacts, emails, suppressionList, userProfiles } from "@/lib/db/schema";

// Database access for the send guard. User data is scoped by userId; the outreach log is
// read across users by design (the per-contact cap), and holds no message content.

const lower = (s: string) => s.trim().toLowerCase();

/** Emails the user sent since `since` (and, if asked, ones still sending). */
export async function countSentSince(userId: string, since: Date, includeSending: boolean) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(emails)
    .where(
      and(
        eq(emails.userId, userId),
        includeSending
          ? sql`(${emails.status} = 'sending' or (${emails.status} = 'sent' and ${emails.sentAt} >= ${since}))`
          : and(eq(emails.status, "sent"), gte(emails.sentAt, since)),
      ),
    );
  return row?.n ?? 0;
}

/** Whether the user already emailed this address since `since`, not counting `exceptEmailId`. */
export async function sentToAddressSince(userId: string, address: string, since: Date, exceptEmailId?: string) {
  const rows = await db
    .select({ id: emails.id })
    .from(emails)
    .where(
      and(
        eq(emails.userId, userId),
        eq(emails.status, "sent"),
        gte(emails.sentAt, since),
        sql`lower(${emails.toAddress}) = ${lower(address)}`,
        exceptEmailId ? ne(emails.id, exceptEmailId) : undefined,
      ),
    )
    .limit(1);
  return rows.length > 0;
}

export async function isSuppressed(userId: string, address: string) {
  const rows = await db
    .select({ id: suppressionList.id })
    .from(suppressionList)
    .where(and(eq(suppressionList.userId, userId), eq(suppressionList.email, lower(address))))
    .limit(1);
  return rows.length > 0;
}

export async function addSuppression(userId: string, address: string, reason: (typeof suppressionList.$inferInsert)["reason"]) {
  await db.insert(suppressionList).values({ userId, email: lower(address), reason }).onConflictDoNothing();
}

/** Outreach emails to this address since `since`, from every user. */
export async function countOutreachToAddress(address: string, since: Date) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(contactOutreachLog)
    .where(and(eq(contactOutreachLog.address, lower(address)), gte(contactOutreachLog.sentAt, since)));
  return row?.n ?? 0;
}

/** Other email contacts at the company, best first, with their recent outreach counts. */
export async function otherEmailContacts(companyId: string, exceptAddress: string, since: Date) {
  return db
    .select({
      value: contacts.value,
      recent: sql<number>`(select count(*)::int from ${contactOutreachLog} l where l.address = lower(${contacts.value}) and l.sent_at >= ${since})`,
    })
    .from(contacts)
    .where(and(eq(contacts.companyId, companyId), eq(contacts.kind, "email"), eq(contacts.status, "active"), sql`lower(${contacts.value}) <> ${lower(exceptAddress)}`))
    .orderBy(desc(contacts.confidence))
    .limit(10);
}

/** Record one sent outreach email. Safe to repeat for the same email. */
export async function logOutreach(row: { address: string; userId: string; emailId: string; companyId: string }) {
  const [contact] = await db
    .select({ id: contacts.id })
    .from(contacts)
    .where(and(eq(contacts.companyId, row.companyId), eq(contacts.kind, "email"), sql`lower(${contacts.value}) = ${lower(row.address)}`))
    .limit(1);
  await db
    .insert(contactOutreachLog)
    .values({ address: lower(row.address), userId: row.userId, emailId: row.emailId, contactId: contact?.id ?? null })
    .onConflictDoNothing();
}

export async function findAutomationState(userId: string) {
  const row = await db.query.userProfiles.findFirst({
    where: eq(userProfiles.userId, userId),
    columns: { automationPausedUntil: true, automationPauseReason: true },
  });
  return { pausedUntil: row?.automationPausedUntil ?? null, reason: row?.automationPauseReason ?? null };
}

export async function setAutomationPause(userId: string, until: Date | null, reason: string | null) {
  await db
    .insert(userProfiles)
    .values({ userId, automationPausedUntil: until, automationPauseReason: reason })
    .onConflictDoUpdate({ target: userProfiles.userId, set: { automationPausedUntil: until, automationPauseReason: reason } });
}

/** The user's latest sent emails, newest first, with whether each bounced. */
export async function latestSends(userId: string, limit: number) {
  const rows = await db
    .select({ bouncedAt: emails.bouncedAt })
    .from(emails)
    .where(and(eq(emails.userId, userId), eq(emails.status, "sent")))
    .orderBy(desc(emails.sentAt))
    .limit(limit);
  return rows.map((r) => ({ bounced: r.bouncedAt !== null }));
}

export async function markBounced(userId: string, emailId: string) {
  const [row] = await db
    .update(emails)
    .set({ bouncedAt: new Date() })
    .where(and(eq(emails.id, emailId), eq(emails.userId, userId), sql`${emails.bouncedAt} is null`))
    .returning({ id: emails.id, toAddress: emails.toAddress });
  return row ?? null;
}

/**
 * Take the next automated send slot for the user: now, or when the last slot's gap ends,
 * whichever is later. One atomic statement, so two sends never get the same slot.
 */
export async function claimSendSlot(userId: string, gapSeconds: number): Promise<Date> {
  await db.insert(userProfiles).values({ userId }).onConflictDoNothing();
  const [row] = await db
    .update(userProfiles)
    .set({ nextAutomatedSendAt: sql`greatest(coalesce(${userProfiles.nextAutomatedSendAt}, now()), now()) + make_interval(secs => ${gapSeconds})` })
    .where(eq(userProfiles.userId, userId))
    .returning({ slot: sql<Date>`${userProfiles.nextAutomatedSendAt} - make_interval(secs => ${gapSeconds})` });
  return new Date(row.slot);
}

/** Move the next free slot to at least `after` (used when a send is deferred past quiet hours). */
export async function pushNextSendSlot(userId: string, after: Date) {
  await db
    .update(userProfiles)
    .set({ nextAutomatedSendAt: sql`greatest(coalesce(${userProfiles.nextAutomatedSendAt}, ${after}), ${after})` })
    .where(eq(userProfiles.userId, userId));
}

export const SUPPRESSION_REASONS = ["unsubscribe", "not_hiring", "rejected", "bounced", "manual"] as const;
