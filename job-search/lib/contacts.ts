import { sql } from "drizzle-orm";
import { db } from "./db";
import { contacts } from "./db/schema";
import type { WebLookup } from "./search/web";

export type ContactRow = Omit<typeof contacts.$inferInsert, "companyId" | "id">;

export async function saveContacts(companyId: string, rows: ContactRow[]) {
  if (!rows.length) return;
  await db
    .insert(contacts)
    .values(rows.map((r) => ({ ...r, companyId })))
    .onConflictDoUpdate({
      target: [contacts.companyId, contacts.kind, contacts.value],
      set: {
        confidence: sql`greatest(${contacts.confidence}, excluded.confidence)`,
        sourceUrl: sql`coalesce(${contacts.sourceUrl}, excluded.source_url)`,
        verified: sql`${contacts.verified} or excluded.verified`,
        updatedAt: new Date(),
      },
    });
}

export const fromWeb = (found: WebLookup["contacts"]): ContactRow[] =>
  found.map((c) => ({ kind: c.kind, value: c.value, label: c.label, sourceUrl: c.sourceUrl, confidence: c.confidence, verified: false, source: "web" as const }));
