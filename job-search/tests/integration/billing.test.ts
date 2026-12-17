import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { hasTestDb } from "./setup";

// Real Postgres: these check the guarantees billing relies on under concurrency.
describe.skipIf(!hasTestDb)("billing credits", async () => {
  const { db } = await import("@/lib/db");
  const { creditReservations, usageCounters, user } = await import("@/lib/db/schema");
  const billing = await import("@/server/modules/billing/billing.service");
  const { PLANS } = await import("@/lib/billing/plans");

  const FREE_AI = PLANS.free.limits.ai;

  async function newUser() {
    const id = `t_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: `${id}@test.local` });
    return id;
  }
  const aiUsed = async (userId: string) => (await billing.usage(userId)).meters.ai.used;
  const statuses = async (userId: string) =>
    (await db.select({ status: creditReservations.status }).from(creditReservations).where(eq(creditReservations.userId, userId))).map((r) => r.status).sort();

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("never lets concurrent requests take more credits than the plan allows", async () => {
    const userId = await newUser();
    const attempts = FREE_AI * 5;
    const keys = await Promise.all(Array.from({ length: attempts }, () => billing.reserve(userId, "ai")));
    const granted = keys.filter((k): k is string => k !== null);
    expect(granted).toHaveLength(FREE_AI);
    expect(new Set(granted).size).toBe(FREE_AI);
    expect(await aiUsed(userId)).toBe(FREE_AI);
    expect(await statuses(userId)).toEqual(Array(FREE_AI).fill("reserved"));
  });

  it("gives Free credits once, and counts email per day on its own", async () => {
    const userId = await newUser();
    await billing.reserve(userId, "email");
    await billing.reserve(userId, "ai");
    const u = await billing.usage(userId);
    expect(u).toMatchObject({ plan: "free", window: "once", resetsAt: null });
    expect(u.meters.ai).toMatchObject({ used: 1, resetsAt: null });
    expect(u.meters.email.used).toBe(1);
    expect(u.meters.email.limit).toBe(PLANS.free.limits.email);
    expect(new Date(u.meters.email.resetsAt!).getTime()).toBeGreaterThan(Date.now());
  });

  it("refunds a credit only once, even when the refund runs twice", async () => {
    const userId = await newUser();
    const key = await billing.reserve(userId, "ai");
    await billing.reserve(userId, "ai");
    expect(await aiUsed(userId)).toBe(2);

    await Promise.all([billing.refund(userId, key!), billing.refund(userId, key!)]);
    await billing.refund(userId, key!);
    expect(await aiUsed(userId)).toBe(1);
    expect(await statuses(userId)).toEqual(["released", "reserved"]);
  });

  it("doesn't refund a credit that was committed", async () => {
    const userId = await newUser();
    const key = await billing.reserve(userId, "ai");
    await billing.commit(userId, key);
    await billing.refund(userId, key!);
    expect(await aiUsed(userId)).toBe(1);
    expect(await statuses(userId)).toEqual(["committed"]);
  });

  it("won't let one user refund another user's reservation", async () => {
    const owner = await newUser();
    const other = await newUser();
    const key = await billing.reserve(owner, "ai");
    await billing.refund(other, key!);
    expect(await aiUsed(owner)).toBe(1);
  });

  it("frees credits for new work after a refund", async () => {
    const userId = await newUser();
    const keys = await Promise.all(Array.from({ length: FREE_AI }, () => billing.reserve(userId, "ai")));
    expect(await billing.reserve(userId, "ai")).toBeNull();
    await billing.refund(userId, keys[0]!);
    expect(await billing.reserve(userId, "ai")).not.toBeNull();
  });

  it("throws a 402 with a clear message when the user is out of credits", async () => {
    const userId = await newUser();
    for (let i = 0; i < FREE_AI; i++) await billing.spend(userId, "ai");
    await expect(billing.spend(userId, "ai")).rejects.toMatchObject({ status: 402, code: "quota_exceeded" });
  });

  it("releases reservations abandoned for over 6 hours, and leaves committed ones", async () => {
    const userId = await newUser();
    const lost = await billing.reserve(userId, "site");
    const done = await billing.reserve(userId, "site");
    const recent = await billing.reserve(userId, "site");
    await billing.commit(userId, done);
    const sevenHoursAgo = new Date(Date.now() - 7 * 3600_000);
    await db
      .update(creditReservations)
      .set({ createdAt: sevenHoursAgo })
      .where(and(eq(creditReservations.userId, userId), sql`${creditReservations.id} in (${lost}, ${done})`));

    await billing.releaseAbandonedReservations();
    const rows = await db.select().from(creditReservations).where(eq(creditReservations.userId, userId));
    const byId = Object.fromEntries(rows.map((r) => [r.id, r.status]));
    expect(byId).toEqual({ [lost!]: "released", [done!]: "committed", [recent!]: "reserved" });
    expect((await billing.usage(userId)).meters.site.used).toBe(2);
  });

  it("still refunds old-style credit keys from jobs queued before this change", async () => {
    const userId = await newUser();
    await billing.reserve(userId, "ai");
    await billing.reserve(userId, "ai");
    const [counter] = await db.select().from(usageCounters).where(eq(usageCounters.userId, userId));
    await billing.refund(userId, counter.periodKey);
    expect(await aiUsed(userId)).toBe(1);
  });
});
