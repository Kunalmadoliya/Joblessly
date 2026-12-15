import { and, eq, sql } from "drizzle-orm";
import { db } from "./db";
import { activities, pipelineEntries, userProfiles } from "./db/schema";
import { publish } from "./queue/events";

export type PipelineStatus = (typeof pipelineEntries.$inferSelect)["status"];

export const STATUS_LABEL: Record<PipelineStatus, string> = {
  to_call: "To call",
  called: "Called",
  awaiting: "Awaiting response",
  selected: "Selected",
  rejected: "Rejected",
};

export async function ensureEntry(userId: string, companyId: string, contactId?: string | null) {
  const [row] = await db
    .insert(pipelineEntries)
    .values({ userId, companyId, contactId: contactId ?? null })
    .onConflictDoUpdate({
      target: [pipelineEntries.userId, pipelineEntries.companyId],

      set: { updatedAt: new Date(), contactId: sql`coalesce(${pipelineEntries.contactId}, excluded.contact_id)` },
    })
    .returning({ id: pipelineEntries.id });
  return row.id;
}

export async function moveEntry(userId: string, entryId: string, status: PipelineStatus, reason: string) {
  const entry = await db.query.pipelineEntries.findFirst({
    where: and(eq(pipelineEntries.id, entryId), eq(pipelineEntries.userId, userId)),
  });
  if (!entry) return null;
  if (entry.status === status) return entry;

  const profile = await db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, userId) });
  const followUpDays = profile?.followUpDays ?? 5;
  const nextFollowUpAt = status === "awaiting" ? new Date(Date.now() + followUpDays * 86_400_000) : null;

  const [updated] = await db
    .update(pipelineEntries)
    .set({ status, nextFollowUpAt })
    .where(eq(pipelineEntries.id, entryId))
    .returning();
  await db.insert(activities).values({
    userId,
    entryId,
    kind: "status_change",
    body: `${STATUS_LABEL[entry.status]} → ${STATUS_LABEL[status]}: ${reason}`,
    meta: { from: entry.status, to: status },
  });
  await publish(userId, { type: "pipeline.changed", entryId, status, reason });
  return updated;
}

export async function logActivity(
  userId: string,
  entryId: string,
  kind: (typeof activities.$inferInsert)["kind"],
  body: string,
  meta?: Record<string, unknown>,
) {
  await db.insert(activities).values({ userId, entryId, kind, body, meta });
}
