import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

// Real Postgres; OpenAI and the Redis counter are faked.
const fake = vi.hoisted(() => ({ aiCalls: 0, counters: new Map<string, number>(), redisDown: false }));
vi.mock("@/server/integrations/openai", () => ({
  aiEnabled: () => true,
  embed: async () => null,
  classifyMail: async () => {
    fake.aiCalls++;
    return { category: "noise", outcome: null, confidence: 0.9, reason: "test" };
  },
}));
vi.mock("@/server/cache/redis-safe", () => ({
  incrementWindow: async (key: string) => {
    if (fake.redisDown) return null;
    const n = (fake.counters.get(key) ?? 0) + 1;
    fake.counters.set(key, n);
    return n;
  },
}));

describe.skipIf(!hasTestDb)("inbox AI budget", async () => {
  const { db } = await import("@/lib/db");
  const { user } = await import("@/lib/db/schema");
  const { decide } = await import("@/server/modules/inbox/classify");
  const { INBOX_AI_PER_DAY } = await import("@/server/modules/inbox/inbox-ai-budget");

  async function newUser() {
    const id = `t_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: `${id}@test.local` });
    return id;
  }
  /** A personal-looking email from an unknown sender: rules can't sort it, so AI would. */
  const mail = (i: number) => ({
    id: `m${i}`,
    threadId: `t${i}-${randomUUID()}`,
    labelIds: ["INBOX"],
    from: `Person ${i} <p${i}@unknown-${i}.test>`,
    fromAddress: `p${i}@unknown-${i}.test`,
    fromDomain: `unknown-${i}.test`,
    subject: "Hello",
    snippet: "Quick question",
    receivedAt: new Date(),
    headers: {},
  });
  const body = async () => "Quick question";

  beforeEach(() => {
    fake.aiCalls = 0;
    fake.counters.clear();
    fake.redisDown = false;
  });

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("stops using AI after the daily budget, and asks the user to review the rest", async () => {
    const userId = await newUser();
    const results = [];
    for (let i = 0; i < INBOX_AI_PER_DAY + 3; i++) results.push(await decide(userId, mail(i), body));
    expect(fake.aiCalls).toBe(INBOX_AI_PER_DAY);
    expect(results.slice(0, INBOX_AI_PER_DAY).every((r) => r.decidedBy === "ai" && !r.needsReview)).toBe(true);
    expect(results.slice(INBOX_AI_PER_DAY).every((r) => r.category === "unknown" && r.needsReview)).toBe(true);
  });

  it("counts each user separately", async () => {
    const a = await newUser();
    const b = await newUser();
    for (let i = 0; i < INBOX_AI_PER_DAY + 1; i++) await decide(a, mail(i), body);
    const before = fake.aiCalls;
    await decide(b, mail(999), body);
    expect(fake.aiCalls).toBe(before + 1);
  });

  it("still sorts with AI if Redis doesn't answer", async () => {
    const userId = await newUser();
    fake.redisDown = true;
    expect((await decide(userId, mail(1), body)).decidedBy).toBe("ai");
  });
});
