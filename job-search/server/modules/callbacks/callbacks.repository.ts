import { and, asc, eq, isNull, lte, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { callbacks, companies, contacts, pipelineEntries } from "@/lib/db/schema";

// Database access for call-back reminders. Every query is scoped by userId.

export type CallbackRowDb = typeof callbacks.$inferSelect;

export async function insertCallback(userId: string, entryId: string, dueAt: Date, note: string, attempt: number) {
  const [row] = await db.insert(callbacks).values({ userId, entryId, dueAt, note, attempt }).returning();
  return row;
}

export async function countCallbacksForEntry(userId: string, entryId: string) {
  return db.$count(callbacks, and(eq(callbacks.entryId, entryId), eq(callbacks.userId, userId)));
}

export async function rescheduleCallback(userId: string, id: string, dueAt: Date) {
  const [row] = await db
    .update(callbacks)
    .set({ dueAt, status: "pending", notifiedAt: null })
    .where(and(eq(callbacks.id, id), eq(callbacks.userId, userId)))
    .returning();
  return row ?? null;
}

export async function setCallbackStatus(userId: string, id: string, status: "done" | "dismissed") {
  const [row] = await db
    .update(callbacks)
    .set({ status })
    .where(and(eq(callbacks.id, id), eq(callbacks.userId, userId)))
    .returning();
  return row ?? null;
}

/** Dismiss every pending call-back for one board entry. Returns how many were cancelled. */
export async function dismissPendingForEntry(userId: string, entryId: string) {
  const rows = await db
    .update(callbacks)
    .set({ status: "dismissed" })
    .where(and(eq(callbacks.entryId, entryId), eq(callbacks.userId, userId), eq(callbacks.status, "pending")))
    .returning({ id: callbacks.id });
  return rows.length;
}

/**
 * Claim a due reminder for notifying: succeeds once per due time. A retry, or a
 * reminder that was closed, snoozed later or already sent, gets null.
 */
export async function claimDueCallback(userId: string, id: string, now: Date) {
  const [row] = await db
    .update(callbacks)
    .set({ notifiedAt: now })
    .where(
      and(
        eq(callbacks.id, id),
        eq(callbacks.userId, userId),
        eq(callbacks.status, "pending"),
        isNull(callbacks.notifiedAt),
        lte(callbacks.dueAt, new Date(now.getTime() + 5_000)),
      ),
    )
    .returning();
  return row ?? null;
}

export async function findEntryCompany(userId: string, entryId: string) {
  const [row] = await db
    .select({ companyId: companies.id, name: companies.name, status: pipelineEntries.status })
    .from(pipelineEntries)
    .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
    .where(and(eq(pipelineEntries.id, entryId), eq(pipelineEntries.userId, userId)));
  return row ?? null;
}

export async function findBestPhone(companyId: string) {
  const row = await db.query.contacts.findFirst({
    where: and(eq(contacts.companyId, companyId), eq(contacts.kind, "phone")),
    orderBy: (c, { desc }) => [desc(c.confidence)],
  });
  return row?.value ?? null;
}

export async function listPendingCallbacks(userId: string) {
  return db
    .select({
      id: callbacks.id,
      dueAt: callbacks.dueAt,
      note: callbacks.note,
      attempt: callbacks.attempt,
      entryId: callbacks.entryId,
      company: { id: companies.id, name: companies.name },
      phone: sql<string | null>`(select c.value from contacts c where c.company_id = ${companies.id} and c.kind = 'phone' order by c.confidence desc limit 1)`,
    })
    .from(callbacks)
    .innerJoin(pipelineEntries, eq(pipelineEntries.id, callbacks.entryId))
    .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
    .where(and(eq(callbacks.userId, userId), eq(callbacks.status, "pending")))
    .orderBy(asc(callbacks.dueAt))
    .limit(50);
}
export type CallbackRow = Awaited<ReturnType<typeof listPendingCallbacks>>[number];
