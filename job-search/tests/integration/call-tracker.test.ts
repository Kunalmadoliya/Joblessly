import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

// Stand-ins for Redis pub/sub and Inngest, so these tests need only Postgres.
const published = vi.hoisted(() => [] as { userId: string; event: { type: string } }[]);
vi.mock("@/server/realtime/publish", () => ({
  publish: async (userId: string, event: { type: string }) => {
    published.push({ userId, event });
  },
}));
vi.mock("@/server/inngest/client", () => ({ inngest: { send: async () => ({ ids: [] }) } }));

describe.skipIf(!hasTestDb)("call tracker", async () => {
  const { db } = await import("@/lib/db");
  const { callbacks, companies, user } = await import("@/lib/db/schema");
  const pipeline = await import("@/server/modules/pipeline/pipeline.service");
  const reminders = await import("@/server/modules/callbacks/callbacks.service");
  const { insertCallback } = await import("@/server/modules/callbacks/callbacks.repository");

  const ago = (min: number) => new Date(Date.now() - min * 60_000);

  async function newEntry() {
    const userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.local` });
    const [company] = await db
      .insert(companies)
      .values({ domain: `${userId}.test`, name: "Acme" })
      .returning({ id: companies.id });
    const entryId = await pipeline.ensureEntry(userId, company.id);
    return { userId, entryId };
  }
  const statusOf = async (id: string) => (await db.select({ s: callbacks.status }).from(callbacks).where(eq(callbacks.id, id)))[0].s;
  const dueEvents = (userId: string) => published.filter((p) => p.userId === userId && p.event.type === "callback.due");

  beforeEach(() => {
    published.length = 0;
  });

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
    await db.execute(sql`delete from companies where domain like 't\\_%.test'`);
  });

  it("cancels pending call-backs when a company is rejected, and never reminds about it", async () => {
    const { userId, entryId } = await newEntry();
    const cb = await insertCallback(userId, entryId, ago(1), "", 1);

    await pipeline.moveEntry(userId, entryId, "rejected", "moved by you");
    expect(await statusOf(cb.id)).toBe("dismissed");

    expect(await reminders.notifyCallbackDue(userId, cb.id)).toEqual({ notified: false });
    expect(dueEvents(userId)).toHaveLength(0);
  });

  it("refuses a new call-back for a company that's already selected", async () => {
    const { userId, entryId } = await newEntry();
    await pipeline.moveEntry(userId, entryId, "selected", "moved by you");
    await expect(pipeline.addCallback(userId, entryId, 30, "")).rejects.toMatchObject({ status: 409 });
  });

  it("sends a due reminder once, even when the wake-up runs twice at the same time", async () => {
    const { userId, entryId } = await newEntry();
    const cb = await insertCallback(userId, entryId, ago(1), "ask for HR", 1);

    const results = await Promise.all([reminders.notifyCallbackDue(userId, cb.id), reminders.notifyCallbackDue(userId, cb.id)]);
    expect(results.filter((r) => r.notified)).toHaveLength(1);
    await reminders.notifyCallbackDue(userId, cb.id);
    expect(dueEvents(userId)).toHaveLength(1);
  });

  it("doesn't remind early after a snooze, and doesn't act on another user's reminder", async () => {
    const { userId, entryId } = await newEntry();
    const other = await newEntry();
    const cb = await insertCallback(userId, entryId, ago(1), "", 1);

    await reminders.snoozeCallback(userId, cb.id, 60);
    expect(await reminders.notifyCallbackDue(userId, cb.id)).toEqual({ notified: false });
    expect(await reminders.notifyCallbackDue(other.userId, cb.id)).toEqual({ notified: false });
    expect(dueEvents(userId)).toHaveLength(0);
  });
});
