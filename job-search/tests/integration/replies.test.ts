import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

const state = vi.hoisted(() => ({ sync: true, events: [] as unknown[], sent: [] as unknown[] }));
vi.mock("@/lib/env", async (orig) => {
  const real = await orig<typeof import("@/lib/env")>();
  return { ...real, features: { ...real.features, gmailSync: () => state.sync, openai: () => false } };
});
vi.mock("@/server/modules/gmail/gmail.service", () => ({ gmailAccess: async () => ({ canSend: true, canRead: true }) }));
vi.mock("@/server/realtime/publish", () => ({ publish: async (_: string, e: unknown) => void state.events.push(e) }));
vi.mock("@/server/inngest/client", () => ({ inngest: { send: async (e: unknown) => void state.sent.push(e) } }));
vi.mock("@/server/modules/callbacks/callbacks.service", () => ({ scheduleCallback: async () => ({}) }));

describe.skipIf(!hasTestDb)("replies and follow-ups", async () => {
  const { db } = await import("@/lib/db");
  const { companies, emails, entitlements, followUps, replyEvents, user } = await import("@/lib/db/schema");
  const svc = await import("@/server/modules/replies/replies.service");
  const repo = await import("@/server/modules/replies/replies.repository");
  const guardRepo = await import("@/server/modules/emails/send-guard.repository");
  const { eq } = await import("drizzle-orm");

  async function setup(plan: "free" | "pro" = "pro") {
    const userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Aarav Mehta", email: `${userId}@test.local` });
    if (plan === "pro") await db.insert(entitlements).values({ userId, plan: "pro", periodEnd: new Date(Date.now() + 30 * 86_400_000) }).onConflictDoNothing();
    const [c] = await db.insert(companies).values({ domain: `${userId}.test`, name: "Acme" }).returning({ id: companies.id });
    const [e] = await db
      .insert(emails)
      .values({ userId, companyId: c.id, toAddress: "hr@acme.test", subject: "Application: Backend Intern", body: "Hello", status: "sent", sentAt: new Date(Date.now() - 4 * 86_400_000), gmailThreadId: `th_${userId}`, gmailMessageId: `m_${userId}` })
      .returning();
    return { userId, companyId: c.id, email: { ...e, companyId: c.id } };
  }
  const item = (id: string, threadId: string, from = "hr@acme.test") => ({
    id, threadId, labelIds: ["INBOX"], from, fromAddress: from, fromDomain: from.split("@")[1], subject: "Re: Application", snippet: "", receivedAt: new Date(), headers: {},
  });

  beforeEach(() => {
    state.sync = true;
    state.events = [];
    state.sent = [];
  });
  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("handles the same Gmail message once (idempotent sync)", async () => {
    const { userId, email } = await setup();
    const m = item(`g_${randomUUID()}`, email.gmailThreadId!);
    await svc.handleReply(userId, m, email, async () => "", "rejected");
    const again = await svc.handleReply(userId, m, email, async () => "", "rejected");
    expect(again.label).toBeNull();
    const rows = await db.select().from(replyEvents).where(eq(replyEvents.userId, userId));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ label: "rejected" });
    expect(await guardRepo.isSuppressed(userId, "hr@acme.test")).toBe(true);
  });

  it("schedules one follow-up per company and skips it after a reply", async () => {
    const { userId, email } = await setup();
    const first = await svc.scheduleFollowUp(userId, email, new Date(Date.now() - 4 * 86_400_000));
    expect(first).not.toBeNull();
    expect(await svc.scheduleFollowUp(userId, email)).toBeNull();
    await svc.handleReply(userId, item(`g_${randomUUID()}`, email.gmailThreadId!), email, async () => "", "info_request");
    expect(await svc.runFollowUp(userId, first!.id)).toMatchObject({ status: "skipped" });
  });

  it("keeps the follow-up after an auto-reply, and sends it in the thread", async () => {
    const { userId, email } = await setup();
    const fu = await svc.scheduleFollowUp(userId, email, new Date(Date.now() - 4 * 86_400_000));
    await svc.handleReply(userId, item(`g_${randomUUID()}`, email.gmailThreadId!), email, async () => "", "auto_ack");
    expect(await svc.runFollowUp(userId, fu!.id)).toEqual({ status: "sent" });
    const [row] = await db.select().from(followUps).where(eq(followUps.id, fu!.id));
    const [sent] = await db.select().from(emails).where(eq(emails.id, row.followUpEmailId!));
    expect(sent).toMatchObject({ kind: "follow_up", gmailThreadId: email.gmailThreadId, subject: "Re: Application: Backend Intern" });
    expect(await svc.runFollowUp(userId, fu!.id)).toMatchObject({ status: "skipped" });
  });

  it("does nothing on a plan without follow-ups or with the flag off", async () => {
    const { userId, email } = await setup("free");
    expect(await svc.scheduleFollowUp(userId, email)).toBeNull();
    const pro = await setup();
    state.sync = false;
    expect(await svc.scheduleFollowUp(pro.userId, pro.email)).toBeNull();
  });

  it("a bounce marks only the user's own email and stops the follow-up", async () => {
    const { userId, email } = await setup();
    const fu = await svc.scheduleFollowUp(userId, email, new Date(Date.now() - 4 * 86_400_000));
    await svc.handleBounce(userId, email);
    expect((await repo.findFollowUp(userId, fu!.id))?.status).toBe("skipped");
    const [row] = await db.select().from(emails).where(eq(emails.id, email.id));
    expect(row.bouncedAt).not.toBeNull();
  });
});
