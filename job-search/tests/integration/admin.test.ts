import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

const fake = vi.hoisted(() => {
  process.env.ADMIN_EMAILS = "boss@test.local";
  return { sent: [] as { name: string; data: { userId: string } }[], gmailSends: 0 };
});
vi.mock("@/server/inngest/client", () => ({
  inngest: {
    send: async (e: { name: string; data: { userId: string } } | { name: string; data: { userId: string } }[]) => {
      fake.sent.push(...(Array.isArray(e) ? e : [e]));
      return { ids: [] };
    },
  },
}));
vi.mock("@/server/modules/gmail/gmail.service", () => ({
  GmailNotConnected: class extends Error {},
  sendGmail: async () => {
    fake.gmailSends++;
    return { id: "m1", threadId: "t1" };
  },
}));
vi.mock("@/server/realtime/publish", () => ({ publish: async () => undefined }));

describe.skipIf(!hasTestDb)("admin and blocked accounts", async () => {
  const { db } = await import("@/lib/db");
  const { adminActions, companies, emails, entitlements, session, user, userProfiles } = await import("@/lib/db/schema");
  const admin = await import("@/server/modules/admin/admin.service");
  const { sendApprovedEmail } = await import("@/server/modules/emails/send.service");
  const { fanOutInboxSync } = await import("@/server/modules/maintenance/maintenance.service");

  const boss = { id: "t_boss", name: "Boss", email: "boss@test.local" };
  async function newUser(email?: string) {
    const id = `t_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: email ?? `${id}@test.local` });
    return id;
  }
  const log = async (userId: string) =>
    db.select({ action: adminActions.action, detail: adminActions.detail, by: adminActions.adminEmail }).from(adminActions).where(eq(adminActions.targetUserId, userId));

  beforeEach(() => {
    fake.sent.length = 0;
    fake.gmailSends = 0;
  });

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
    await db.execute(sql`delete from admin_actions where admin_user_id = 't_boss'`);
  });

  it("records every change an admin makes, with before and after", async () => {
    const userId = await newUser();
    await admin.changeUser(boss, userId, { action: "plan", plan: "pro", days: 30 });
    await admin.changeUser(boss, userId, { action: "credits", site: 5, email: 0, draft: 2, resume_scan: 1 });
    await admin.changeUser(boss, userId, { action: "block", reason: "spam" });
    await admin.changeUser(boss, userId, { action: "unblock" });

    expect(await log(userId)).toEqual([
      { action: "plan", detail: { from: "free", to: "pro", days: 30 }, by: "boss@test.local" },
      { action: "credits", detail: { from: { site: 0, email: 0, draft: 0, resume_scan: 0 }, to: { site: 5, email: 0, draft: 2, resume_scan: 1 } }, by: "boss@test.local" },
      { action: "block", detail: { reason: "spam" }, by: "boss@test.local" },
      { action: "unblock", detail: {}, by: "boss@test.local" },
    ]);
    const detail = await admin.userDetail(userId);
    expect(detail.actions.map((a) => a.action)).toEqual(["unblock", "block", "credits", "plan"]);
    expect((await db.select().from(entitlements).where(eq(entitlements.userId, userId)))[0]).toMatchObject({ plan: "pro", extraSite: 5, extraDraft: 2, extraScan: 1 });
  });

  it("gives 404 for a user that doesn't exist, and records nothing", async () => {
    await expect(admin.changeUser(boss, "t_missing", { action: "plan", plan: "power", days: 30 })).rejects.toMatchObject({ status: 404 });
    await expect(admin.changeUser(boss, "t_missing", { action: "credits", site: 1, email: 1, draft: 1, resume_scan: 1 })).rejects.toMatchObject({ status: 404 });
    expect(await log("t_missing")).toEqual([]);
  });

  it("won't block an admin, and blocking signs the user out", async () => {
    const otherAdmin = await newUser("Boss@Test.local");
    await expect(admin.changeUser(boss, otherAdmin, { action: "block" })).rejects.toMatchObject({ status: 400 });

    const userId = await newUser();
    await db.insert(session).values({ id: randomUUID(), userId, token: randomUUID(), expiresAt: new Date(Date.now() + 86_400_000) });
    await admin.changeUser(boss, userId, { action: "block" });
    expect(await db.select().from(session).where(eq(session.userId, userId))).toHaveLength(0);
  });

  it("searches names and emails literally, so _ and % aren't wildcards", async () => {
    const tag = randomUUID().slice(0, 8);
    await newUser(`a_b-${tag}@test.local`);
    await newUser(`axb-${tag}@test.local`);
    const found = await admin.listUsers(`a_b-${tag}`);
    expect(found.map((u) => u.email)).toEqual([`a_b-${tag}@test.local`]);
  });

  it("doesn't send an email approved before the account was blocked", async () => {
    const userId = await newUser();
    const [company] = await db.insert(companies).values({ domain: `${userId}.test`, name: "Acme" }).returning({ id: companies.id });
    const [email] = await db
      .insert(emails)
      .values({ userId, companyId: company.id, toAddress: "hr@acme.test", subject: "Hi", body: "Hello", status: "sending" })
      .returning({ id: emails.id });
    await admin.changeUser(boss, userId, { action: "block", reason: "spam" });

    await expect(sendApprovedEmail({ emailId: email.id, userId, periodKey: "k" })).rejects.toThrow(/blocked/);
    expect(fake.gmailSends).toBe(0);
    await db.execute(sql`delete from companies where id = ${company.id}`);
  });

  it("doesn't sync the inbox of a blocked account", async () => {
    const active = await newUser();
    const blocked = await newUser();
    await db.insert(userProfiles).values([
      { userId: active, inboxSyncEnabled: true },
      { userId: blocked, inboxSyncEnabled: true },
    ]);
    await admin.changeUser(boss, blocked, { action: "block" });
    await fanOutInboxSync();
    const synced = fake.sent.map((e) => e.data.userId);
    expect(synced).toContain(active);
    expect(synced).not.toContain(blocked);
  });
});
