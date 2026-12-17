import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { activities, companies, contacts, pipelineEntries, userProfiles } from "@/lib/db/schema";

// Database access for the board (pipeline entries) and its activity history.
// Every query is scoped by userId.

export type EntryRow = typeof pipelineEntries.$inferSelect;
export type ActivityKind = (typeof activities.$inferInsert)["kind"];

export async function findEntry(userId: string, entryId: string): Promise<EntryRow | null> {
  return (await db.query.pipelineEntries.findFirst({ where: and(eq(pipelineEntries.id, entryId), eq(pipelineEntries.userId, userId)) })) ?? null;
}

/** Put a company on the board, or return its existing entry. Keeps an already-chosen contact. */
export async function upsertEntry(userId: string, companyId: string, contactId: string | null) {
  const [row] = await db
    .insert(pipelineEntries)
    .values({ userId, companyId, contactId })
    .onConflictDoUpdate({
      target: [pipelineEntries.userId, pipelineEntries.companyId],
      set: { updatedAt: new Date(), contactId: sql`coalesce(${pipelineEntries.contactId}, excluded.contact_id)` },
    })
    .returning({ id: pipelineEntries.id });
  return row.id;
}

export async function updateEntry(
  userId: string,
  entryId: string,
  set: Partial<Pick<typeof pipelineEntries.$inferInsert, "status" | "notes" | "nextFollowUpAt">>,
) {
  const [row] = await db
    .update(pipelineEntries)
    .set(set)
    .where(and(eq(pipelineEntries.id, entryId), eq(pipelineEntries.userId, userId)))
    .returning();
  return row ?? null;
}

export async function deleteEntry(userId: string, entryId: string) {
  await db.delete(pipelineEntries).where(and(eq(pipelineEntries.id, entryId), eq(pipelineEntries.userId, userId)));
}

export async function insertActivity(userId: string, entryId: string, kind: ActivityKind, body: string, meta?: Record<string, unknown>) {
  await db.insert(activities).values({ userId, entryId, kind, body, meta });
}

export async function findFollowUpDays(userId: string) {
  const row = await db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, userId), columns: { followUpDays: true } });
  return row?.followUpDays ?? 5;
}

/** The whole board, newest activity first. */
export async function listBoard(userId: string) {
  return db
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
}
export type PipelineRow = Awaited<ReturnType<typeof listBoard>>[number];
