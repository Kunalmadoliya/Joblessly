import { and, asc, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { callbacks, companies, contacts, pipelineEntries } from "./db/schema";
import { inngest } from "@/server/inngest/client";
import { callbackScheduled } from "@/server/inngest/events";

export async function scheduleCallback(userId: string, entryId: string, inMinutes: number, note = "", attempt = 1) {
  const dueAt = new Date(Date.now() + inMinutes * 60_000);
  const [row] = await db.insert(callbacks).values({ userId, entryId, dueAt, note, attempt }).returning();
  await enqueue(row.id, userId, dueAt);
  return row;
}

async function enqueue(callbackId: string, userId: string, dueAt: Date) {
  await inngest.send(
    callbackScheduled.create({ callbackId, userId, dueAt: dueAt.toISOString() }, { id: `cb-${callbackId}-${dueAt.getTime()}` }),
  );
}

export async function snoozeCallback(userId: string, id: string, inMinutes: number) {
  const dueAt = new Date(Date.now() + inMinutes * 60_000);
  const [row] = await db
    .update(callbacks)
    .set({ dueAt, status: "pending", notifiedAt: null })
    .where(and(eq(callbacks.id, id), eq(callbacks.userId, userId)))
    .returning();
  if (row) await enqueue(row.id, userId, dueAt);
  return row ?? null;
}

export async function closeCallback(userId: string, id: string, status: "done" | "dismissed") {
  const [row] = await db
    .update(callbacks)
    .set({ status })
    .where(and(eq(callbacks.id, id), eq(callbacks.userId, userId)))
    .returning();
  return row ?? null;
}

export async function listCallbacks(userId: string) {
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
export type CallbackRow = Awaited<ReturnType<typeof listCallbacks>>[number];

export async function bestPhone(companyId: string) {
  const row = await db.query.contacts.findFirst({
    where: and(eq(contacts.companyId, companyId), eq(contacts.kind, "phone")),
    orderBy: (c, { desc }) => [desc(c.confidence)],
  });
  return row?.value ?? null;
}
