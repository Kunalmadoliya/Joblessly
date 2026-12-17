import type { ContactRow } from "./companies.repository";

/**
 * Merge rows that share kind and value (for example jobs@ found on the site and
 * also guessed as a role address). Postgres rejects an upsert that touches the
 * same row twice in one statement, so this must run before every insert.
 * Keeps the most confident row; it counts as verified if any copy was.
 */
export function mergeDuplicateContacts(rows: ContactRow[]): ContactRow[] {
  const byKey = new Map<string, ContactRow>();
  for (const row of rows) {
    const key = `${row.kind}:${row.value}`;
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, row);
      continue;
    }
    const best = (row.confidence ?? 0) > (prev.confidence ?? 0) ? row : prev;
    byKey.set(key, { ...best, verified: Boolean(prev.verified || row.verified), sourceUrl: best.sourceUrl ?? prev.sourceUrl ?? row.sourceUrl });
  }
  return [...byKey.values()];
}
