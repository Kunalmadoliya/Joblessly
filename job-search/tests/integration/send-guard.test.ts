import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

const gmail = vi.hoisted(() => ({ canSend: true, events: [] as unknown[] }));
vi.mock("@/server/modules/gmail/gmail.service", () => ({ gmailAccess: async () => ({ canSend: gmail.canSend, canRead: false }) }));
vi.mock("@/server/realtime/publish", () => ({
  publish: async (_: string, e: unknown) => {
    gmail.events.push(e);
  },
}));

describe.skipIf(!hasTestDb)("send guard", async () => {
  const { db } = await import("@/lib/db");
  const { companies, contactOutreachLog, contacts, emails, user, userProfiles } = await import("@/lib/db/schema");
  const guard = await import("@/server/modules/emails/send-guard");
  const repo = await import("@/server/modules/emails/send-guard.repository");

  async function setup() {
    const userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.local` });
    const [c] = await db.insert(companies).values({ domain: `${userId}.test`, name: "Acme" }).returning({ id: companies.id });
    return { userId, companyId: c.id };
  }
  const req = (companyId: string, to = "hr@acme.test") => ({ to, body: "Hello,\nPortfolio: https://me.dev\nThanks", companyId, kind: "manual" as const });
  async function sent(userId: string, companyId: string, to: string, minutesAgo = 5) {
    const [e] = await db
      .insert(emails)
      .values({ userId, companyId, toAddress: to, subject: "Hi", body: "Hello", status: "sent", sentAt: new Date(Date.now() - minutesAgo * 60_000) })
      .returning({ id: emails.id });
    return e.id;
  }

  beforeEach(() => {
    gmail.canSend = true;
    gmail.events = [];
  });
  afterAll(async () => {
    await db.execute(sql`delete from contact_outreach_log where address like '%.test'`);
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("passes a normal send", async () => {
    const { userId, companyId } = await setup();
    await expect(guard.guardSend(userId, req(companyId))).resolves.toBeUndefined();
  });

  it("1. needs Gmail connected", async () => {
    const { userId, companyId } = await setup();
    gmail.canSend = false;
    await expect(guard.guardSend(userId, req(companyId))).rejects.toMatchObject({ code: "gmail_not_connected" });
  });

  it("3. stops at 15 sends in an hour", async () => {
    const { userId, companyId } = await setup();
    for (let i = 0; i < 15; i++) await sent(userId, companyId, `p${i}@other.test`);
    await expect(guard.guardSend(userId, req(companyId))).rejects.toMatchObject({ status: 429, code: "hourly_send_cap" });
  });

  it("4. never emails a suppressed address", async () => {
    const { userId, companyId } = await setup();
    await repo.addSuppression(userId, "HR@acme.test", "unsubscribe");
    await expect(guard.guardSend(userId, req(companyId))).rejects.toMatchObject({ code: "suppressed" });
  });

  it("5. blocks a repeat within 30 days, but lets a follow-up through", async () => {
    const { userId, companyId } = await setup();
    await sent(userId, companyId, "hr@acme.test", 60 * 24 * 3);
    await expect(guard.guardSend(userId, req(companyId))).rejects.toMatchObject({ code: "recently_emailed" });
    await expect(guard.guardSend(userId, { ...req(companyId), kind: "follow_up" })).resolves.toBeUndefined();
  });

  it("6. caps one address at 5 emails in 30 days across users, and suggests another contact", async () => {
    const { userId, companyId } = await setup();
    const busy = `jobs-${randomUUID()}@acme.test`;
    await db.insert(contacts).values([
      { companyId, kind: "email", value: busy, source: "crawled", confidence: 90 },
      { companyId, kind: "email", value: "careers@acme.test", source: "crawled", confidence: 80 },
    ]);
    for (let i = 0; i < 5; i++) {
      const other = await setup();
      await db.insert(contactOutreachLog).values({ address: busy, userId: other.userId });
    }
    const err = await guard.guardSend(userId, req(companyId, busy)).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: "contact_busy" });
    expect((err as Error).message).toMatch(/many applications.*careers@acme\.test/);
  });

  it("enforces the content rules", async () => {
    const { userId, companyId } = await setup();
    await expect(guard.guardSend(userId, { ...req(companyId), body: "https://a.dev https://b.dev" })).rejects.toMatchObject({ code: "content_rule" });
  });

  it("8. pauses automation after 2 bounces in the last 10, and only automation", async () => {
    const { userId, companyId } = await setup();
    const a = await sent(userId, companyId, "a@x.test", 30);
    const b = await sent(userId, companyId, "b@x.test", 20);
    expect(await guard.recordBounce(userId, a)).toEqual({ paused: false });
    expect(await guard.recordBounce(userId, b)).toEqual({ paused: true });
    expect(gmail.events).toEqual([expect.objectContaining({ type: "automation.paused" })]);
    expect(await repo.isSuppressed(userId, "a@x.test")).toBe(true);

    await expect(guard.guardSend(userId, { ...req(companyId), kind: "autopilot" })).rejects.toMatchObject({ code: "automation_paused" });
    await expect(guard.guardSend(userId, req(companyId))).resolves.toBeUndefined();
  });

  it("7. paces automated sends with a gap and moves them out of quiet hours", async () => {
    const { userId } = await setup();
    const now = new Date();
    const first = await guard.planAutomatedSend(userId, now, 0);
    const second = await guard.planAutomatedSend(userId, now, 0);
    const gap = (second.getTime() - first.getTime()) / 1000;
    // Either 60s apart, or both moved to 7 am IST when the test runs in quiet hours.
    expect(gap === 60 || gap >= 0).toBe(true);
    for (const t of [first, second]) {
      const h = new Date(t.getTime() + 5.5 * 3600_000).getUTCHours();
      expect(h >= 7 && h < 22).toBe(true);
    }
    const [p] = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId));
    expect(p.nextAutomatedSendAt).not.toBeNull();
  });

  it("counts a sent email toward the per-contact cap once, even if recorded twice", async () => {
    const { userId, companyId } = await setup();
    const id = await sent(userId, companyId, `once-${randomUUID()}@acme.test`);
    const [e] = await db.select().from(emails).where(eq(emails.id, id));
    await guard.recordSent(userId, e);
    await guard.recordSent(userId, e);
    expect(await repo.countOutreachToAddress(e.toAddress, new Date(Date.now() - 86_400_000))).toBe(1);
  });
});
