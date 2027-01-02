import { and, asc, eq, isNull, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import { callbacks, companies, pipelineEntries } from "@/lib/db/schema";
import { reachOf } from "@/server/modules/companies/companies.repository";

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

export async function dismissPendingForEntry(userId: string, entryId: string) {
  const rows = await db
    .update(callbacks)
    .set({ status: "dismissed" })
    .where(and(eq(callbacks.entryId, entryId), eq(callbacks.userId, userId), eq(callbacks.status, "pending")))
    .returning({ id: callbacks.id });
  return rows.length;
}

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
  return (await reachOf([companyId])).get(companyId)?.phone ?? null;
}

export async function listPendingCallbacks(userId: string) {
  const rows = await db
    .select({
      id: callbacks.id,
      dueAt: callbacks.dueAt,
      note: callbacks.note,
      attempt: callbacks.attempt,
      entryId: callbacks.entryId,
      company: { id: companies.id, name: companies.name },
    })
    .from(callbacks)
    .innerJoin(pipelineEntries, eq(pipelineEntries.id, callbacks.entryId))
    .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
    .where(and(eq(callbacks.userId, userId), eq(callbacks.status, "pending")))
    .orderBy(asc(callbacks.dueAt))
    .limit(50);
  const reach = await reachOf(rows.map((r) => r.company.id));
  return rows.map((r) => ({ ...r, phone: reach.get(r.company.id)?.phone ?? null }));
}
export type CallbackRow = Awaited<ReturnType<typeof listPendingCallbacks>>[number];
