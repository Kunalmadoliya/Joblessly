import "server-only";
import { embed, embedMany } from "@/server/integrations/openai";
import {
  deleteMemoriesFrom,
  deleteMemoryRow,
  insertMemories,
  latestMemories,
  nearestMemories,
  pruneMemories,
  type MemorySource,
} from "./memory.repository";

export type { MemorySource } from "./memory.repository";

// What the app remembers about the user (from their resume, their notes and email
// outcomes), used to personalise drafts. Stored in Postgres with pgvector embeddings.

/** Memories learned automatically are capped; the resume's and the user's own are never pruned. */
const AUTO_SOURCES: MemorySource[] = ["note", "outcome"];
const MAX_AUTO_MEMORIES = 300;
const LIST_LIMIT = 300;

/** Save facts. Blank, tiny and repeated ones are dropped. Returns how many were new. */
export async function remember(userId: string, items: { content: string; source: MemorySource }[]) {
  const clean = [...new Map(items.map((i) => [i.content.trim().replace(/\s+/g, " "), i])).entries()]
    .filter(([c]) => c.length >= 4)
    .map(([content, i]) => ({ content: content.slice(0, 400), source: i.source }));
  if (!clean.length) return 0;
  // Without embeddings (AI off or failing) memories are still saved; recall falls back to newest.
  const vectors = await embedMany(clean.map((c) => c.content)).catch(() => clean.map(() => null));
  const added = await insertMemories(userId, clean.map((c, i) => ({ ...c, embedding: vectors[i] ?? null })));
  if (clean.some((c) => AUTO_SOURCES.includes(c.source))) await pruneMemories(userId, AUTO_SOURCES, MAX_AUTO_MEMORIES);
  return added;
}

export const forgetSource = (userId: string, source: MemorySource) => deleteMemoriesFrom(userId, source);

/** The memories most relevant to `query` (or the newest, if there's no query or no embeddings). */
export async function recall(userId: string, query: string, k = 8): Promise<string[]> {
  const vector = query.trim() ? await embed(query).catch(() => null) : null;
  if (vector) return nearestMemories(userId, vector, k);
  return (await latestMemories(userId, k)).map((r) => r.content);
}

export const listMemories = (userId: string) => latestMemories(userId, LIST_LIMIT);
export type MemoryRow = Awaited<ReturnType<typeof listMemories>>[number];

export const addManualMemory = (userId: string, content: string) => remember(userId, [{ content, source: "manual" }]);

export const deleteMemory = (userId: string, id: string) => deleteMemoryRow(userId, id);
