import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { contacts, crawlJobs, pipelineEntries } from "@/lib/db/schema";

export async function findCrawlJobByKey(userId: string, key: string) {
  const row = await db.query.crawlJobs.findFirst({
    where: and(eq(crawlJobs.userId, userId), eq(crawlJobs.idempotencyKey, key)),
    columns: { id: true, creditKey: true },
  });
  return row ?? null;
}

/** Create a crawl job under `key`, holding its credit. Returns false if one with that key already exists. */
export async function createCrawlJobOnce(userId: string, query: string, key: string, creditKey: string) {
  const rows = await db
    .insert(crawlJobs)
    .values({ userId, query, idempotencyKey: key, creditKey })
    .onConflictDoNothing({ target: crawlJobs.idempotencyKey })
    .returning({ id: crawlJobs.id });
  return rows.length > 0;
}

/** Add imported contacts to a (shared) company. Existing ones are left alone. Returns the new ids. */
export async function addImportedContacts(companyId: string, email: string | null, phone: string | null) {
  const rows: (typeof contacts.$inferInsert)[] = [];
  if (email) rows.push({ companyId, kind: "email", value: email, source: "import", confidence: 80, verified: false });
  if (phone) rows.push({ companyId, kind: "phone", value: phone, source: "import", confidence: 80, verified: true });
  if (!rows.length) return [];
  const inserted = await db.insert(contacts).values(rows).onConflictDoNothing().returning({ id: contacts.id });
  return inserted.map((r) => r.id);
}

export async function setEntryNotes(userId: string, entryId: string, notes: string) {
  await db
    .update(pipelineEntries)
    .set({ notes })
    .where(and(eq(pipelineEntries.id, entryId), eq(pipelineEntries.userId, userId)));
}
