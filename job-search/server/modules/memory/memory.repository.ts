import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { userMemories } from "@/lib/db/schema";

export type MemorySource = (typeof userMemories.$inferInsert)["source"];

export async function insertMemories(userId: string, items: { content: string; source: MemorySource; embedding: number[] | null }[]) {
  if (!items.length) return 0;
  const rows = await db
    .insert(userMemories)
    .values(items.map((i) => ({ userId, ...i })))
    .onConflictDoNothing()
    .returning({ id: userMemories.id });
  return rows.length;
}

export async function pruneMemories(userId: string, sources: MemorySource[], keep: number) {
  const older = db
    .select({ id: userMemories.id })
    .from(userMemories)
    .where(and(eq(userMemories.userId, userId), inArray(userMemories.source, sources)))
    .orderBy(desc(userMemories.createdAt))
    .offset(keep);
  await db.delete(userMemories).where(inArray(userMemories.id, older));
}

export async function deleteMemoriesFrom(userId: string, source: MemorySource) {
  await db.delete(userMemories).where(and(eq(userMemories.userId, userId), eq(userMemories.source, source)));
}

export async function nearestMemories(userId: string, vector: number[], k: number, sources?: MemorySource[]) {
  const rows = await db
    .select({ content: userMemories.content })
    .from(userMemories)
    .where(and(eq(userMemories.userId, userId), isNotNull(userMemories.embedding), sources ? inArray(userMemories.source, sources) : undefined))
    .orderBy(sql`${userMemories.embedding} <=> ${JSON.stringify(vector)}::vector`)
    .limit(k);
  return rows.map((r) => r.content);
}

export async function latestMemories(userId: string, k: number, sources?: MemorySource[]) {
  return db
    .select({ id: userMemories.id, content: userMemories.content, source: userMemories.source, createdAt: userMemories.createdAt })
    .from(userMemories)
    .where(and(eq(userMemories.userId, userId), sources ? inArray(userMemories.source, sources) : undefined))
    .orderBy(desc(userMemories.createdAt))
    .limit(k);
}

export async function memoriesByIds(userId: string, ids: string[]) {
  if (!ids.length) return [];
  return db
    .select({ id: userMemories.id, content: userMemories.content, source: userMemories.source })
    .from(userMemories)
    .where(and(eq(userMemories.userId, userId), inArray(userMemories.id, ids)));
}

export async function memoriesByContent(userId: string, contents: string[]) {
  if (!contents.length) return [];
  return db
    .select({ id: userMemories.id, content: userMemories.content, source: userMemories.source })
    .from(userMemories)
    .where(and(eq(userMemories.userId, userId), inArray(userMemories.content, contents)));
}

export async function deleteMemoryRow(userId: string, id: string) {
  await db.delete(userMemories).where(and(eq(userMemories.userId, userId), eq(userMemories.id, id)));
}
