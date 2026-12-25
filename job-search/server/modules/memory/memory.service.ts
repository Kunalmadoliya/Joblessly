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

const AUTO_SOURCES: MemorySource[] = ["note", "outcome"];
const MAX_AUTO_MEMORIES = 300;
const LIST_LIMIT = 300;

export async function remember(userId: string, items: { content: string; source: MemorySource }[]) {
  const clean = [...new Map(items.map((i) => [i.content.trim().replace(/\s+/g, " "), i])).entries()]
    .filter(([c]) => c.length >= 4)
    .map(([content, i]) => ({ content: content.slice(0, 400), source: i.source }));
  if (!clean.length) return 0;
  const vectors = await embedMany(clean.map((c) => c.content)).catch(() => clean.map(() => null));
  const added = await insertMemories(userId, clean.map((c, i) => ({ ...c, embedding: vectors[i] ?? null })));
  if (clean.some((c) => AUTO_SOURCES.includes(c.source))) await pruneMemories(userId, AUTO_SOURCES, MAX_AUTO_MEMORIES);
  return added;
}

export const forgetSource = (userId: string, source: MemorySource) => deleteMemoriesFrom(userId, source);

export const CANDIDATE_FACT_SOURCES: MemorySource[] = ["resume", "manual"];

export async function recall(userId: string, query: string, k = 8, sources?: MemorySource[]): Promise<string[]> {
  const vector = query.trim() ? await embed(query).catch(() => null) : null;
  if (vector) return nearestMemories(userId, vector, k, sources);
  return (await latestMemories(userId, k, sources)).map((r) => r.content);
}

export const listMemories = (userId: string) => latestMemories(userId, LIST_LIMIT);
export type MemoryRow = Awaited<ReturnType<typeof listMemories>>[number];

export const addManualMemory = (userId: string, content: string) => remember(userId, [{ content, source: "manual" }]);

export const deleteMemory = (userId: string, id: string) => deleteMemoryRow(userId, id);
