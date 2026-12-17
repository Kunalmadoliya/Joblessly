import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { hasTestDb } from "./setup";

// Real Postgres; AI is off in tests, so memories are saved without embeddings.
describe.skipIf(!hasTestDb)("memory", async () => {
  const { db } = await import("@/lib/db");
  const { user, userMemories } = await import("@/lib/db/schema");
  const memory = await import("@/server/modules/memory/memory.service");

  async function newUser() {
    const id = `t_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: `${id}@test.local` });
    return id;
  }
  const countBySource = async (userId: string) => {
    const rows = await db.select({ source: userMemories.source }).from(userMemories).where(eq(userMemories.userId, userId));
    return rows.reduce<Record<string, number>>((acc, r) => ({ ...acc, [r.source]: (acc[r.source] ?? 0) + 1 }), {});
  };

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("caps automatically learned memories without ever deleting the user's own or the resume's", async () => {
    const userId = await newUser();
    await memory.addManualMemory(userId, "I only want remote roles");
    await memory.remember(userId, [{ content: "Five years of React", source: "resume" }]);
    await memory.remember(
      userId,
      Array.from({ length: 320 }, (_, i) => ({ content: `Learned fact number ${i}`, source: i % 2 ? ("note" as const) : ("outcome" as const) })),
    );
    expect(await countBySource(userId)).toEqual({ manual: 1, resume: 1, note: 150, outcome: 150 });
  });

  it("drops blank, tiny and repeated memories, and recalls the newest without embeddings", async () => {
    const userId = await newUser();
    expect(await memory.remember(userId, [{ content: "  Prefers   Pune  ", source: "manual" }, { content: "Prefers Pune", source: "manual" }, { content: "ok", source: "manual" }])).toBe(1);
    expect(await memory.remember(userId, [{ content: "Prefers Pune", source: "manual" }])).toBe(0);
    expect(await memory.recall(userId, "where to work")).toEqual(["Prefers Pune"]);
  });

  it("deletes only the user's own memory", async () => {
    const owner = await newUser();
    const other = await newUser();
    await memory.addManualMemory(owner, "Speaks Hindi and English");
    const [row] = await memory.listMemories(owner);
    await memory.deleteMemory(other, row.id);
    expect(await memory.listMemories(owner)).toHaveLength(1);
    await memory.deleteMemory(owner, row.id);
    expect(await memory.listMemories(owner)).toHaveLength(0);
  });
});
