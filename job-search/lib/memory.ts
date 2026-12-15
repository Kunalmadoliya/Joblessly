import { and, desc, eq, sql } from "drizzle-orm";
import { embed, embedMany } from "./ai";
import { db } from "./db";
import { userMemories } from "./db/schema";

export type MemorySource = (typeof userMemories.$inferInsert)["source"];
const MAX_MEMORIES = 300;

export async function remember(userId: string, items: { content: string; source: MemorySource }[]) {
  const clean = [...new Map(items.map((i) => [i.content.trim().replace(/\s+/g, " "), i])).entries()]
    .filter(([c]) => c.length >= 4)
    .map(([content, i]) => ({ content: content.slice(0, 400), source: i.source }));
  if (!clean.length) return 0;
  const vectors = await embedMany(clean.map((c) => c.content)).catch(() => clean.map(() => null));
  const rows = await db
    .insert(userMemories)
    .values(clean.map((c, i) => ({ userId, content: c.content, source: c.source, embedding: vectors[i] })))
    .onConflictDoNothing()
    .returning({ id: userMemories.id });
  await db.execute(sql`
    delete from user_memories where id in (
      select id from user_memories where user_id = ${userId} and source <> 'resume'
      order by created_at desc offset ${MAX_MEMORIES}
    )`);
  return rows.length;
}

export async function forgetSource(userId: string, source: MemorySource) {
  await db.delete(userMemories).where(and(eq(userMemories.userId, userId), eq(userMemories.source, source)));
}

export async function recall(userId: string, query: string, k = 8): Promise<string[]> {
  const vector = query.trim() ? await embed(query).catch(() => null) : null;
  const rows = vector
    ? await db
        .select({ content: userMemories.content })
        .from(userMemories)
        .where(and(eq(userMemories.userId, userId), sql`${userMemories.embedding} is not null`))
        .orderBy(sql`${userMemories.embedding} <=> ${JSON.stringify(vector)}::vector`)
        .limit(k)
    : await db.select({ content: userMemories.content }).from(userMemories).where(eq(userMemories.userId, userId)).orderBy(desc(userMemories.createdAt)).limit(k);
  return rows.map((r) => r.content);
}

export async function listMemories(userId: string) {
  return db
    .select({ id: userMemories.id, content: userMemories.content, source: userMemories.source, createdAt: userMemories.createdAt })
    .from(userMemories)
    .where(eq(userMemories.userId, userId))
    .orderBy(desc(userMemories.createdAt))
    .limit(MAX_MEMORIES);
}
export type MemoryRow = Awaited<ReturnType<typeof listMemories>>[number];

export async function deleteMemory(userId: string, id: string) {
  await db.delete(userMemories).where(and(eq(userMemories.userId, userId), eq(userMemories.id, id)));
}
