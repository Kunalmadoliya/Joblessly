import type { ContactRow } from "./companies.repository";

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
