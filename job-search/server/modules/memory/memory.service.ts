import "server-only";
import { embed, embedMany } from "@/server/integrations/openai";
import {
  deleteMemoriesFrom,
  deleteMemoryRow,
  insertMemories,
  latestMemories,
  memoriesByContent,
  memoriesByIds,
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

const OWN_FACTS = 3;
const FACTS_PER_EMAIL = 4;

export type EmailFacts = {
  /** Picked by the user, or added by them. The email has to say these. */
  must: string[];
  /** From the resume, closest to the company. AI may use them. */
  others: string[];
};

/**
 * The facts for a new email. What the user wrote themselves comes first: they added it because they want it said.
 * The resume fills the places that are left.
 */
export async function factsForEmail(userId: string, about: string, pickedIds?: string[]): Promise<EmailFacts> {
  const must = pickedIds ? (await memoriesByIds(userId, pickedIds)).map((m) => m.content) : (await latestMemories(userId, OWN_FACTS, ["manual"])).map((m) => m.content);
  const left = FACTS_PER_EMAIL - must.length;
  const others = left > 0 ? await recall(userId, about, left, ["resume"]).catch(() => []) : [];
  return { must, others };
}

/** For a rewrite: the picked facts, or the user's own facts that are already in the email. */
export async function factsForRewrite(userId: string, inEmail: string[], pickedIds?: string[]): Promise<{ must: string[]; dropped: string[] }> {
  const inside = await memoriesByContent(userId, inEmail);
  if (!pickedIds) return { must: inside.filter((m) => m.source === "manual").map((m) => m.content), dropped: [] };
  const must = (await memoriesByIds(userId, pickedIds)).map((m) => m.content);
  return { must, dropped: inside.map((m) => m.content).filter((f) => !must.includes(f)) };
}

export async function recall(userId: string, query: string, k = 8, sources?: MemorySource[]): Promise<string[]> {
  const vector = query.trim() ? await embed(query).catch(() => null) : null;
  if (vector) return nearestMemories(userId, vector, k, sources);
  return (await latestMemories(userId, k, sources)).map((r) => r.content);
}

export const listMemories = (userId: string) => latestMemories(userId, LIST_LIMIT);
export type MemoryRow = Awaited<ReturnType<typeof listMemories>>[number];

export const addManualMemory = (userId: string, content: string) => remember(userId, [{ content, source: "manual" }]);

export const deleteMemory = (userId: string, id: string) => deleteMemoryRow(userId, id);
