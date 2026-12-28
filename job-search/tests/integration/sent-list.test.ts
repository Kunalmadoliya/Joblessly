import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

const gmail = vi.hoisted(() => ({ fail: null as Error | null }));
const queue = vi.hoisted(() => ({ fail: false }));
vi.mock("@/server/modules/gmail/gmail.service", async () => ({
  GmailNotConnected: (await import("@/server/modules/gmail/gmail-errors")).GmailNotConnected,
  gmailAccess: async () => ({ canSend: true, canRead: false }),
  sendGmail: async () => {
    if (gmail.fail) throw gmail.fail;
    return { id: "m1", threadId: "t1" };
  },
}));
vi.mock("@/server/inngest/client", () => ({
  inngest: {
    send: async () => {
      if (queue.fail) throw new Error("queue down");
    },
  },
}));

describe.skipIf(!hasTestDb)("sent emails", async () => {
  const { db } = await import("@/lib/db");
  const { companies, emails, user } = await import("@/lib/db/schema");
  const { sendNewMail } = await import("@/server/modules/inbox/mailbox.service");
  const { listSent } = await import("@/server/modules/inbox/inbox.repository");
  const { listEmails, findEmailDetail } = await import("@/server/modules/emails/emails.repository");
  const { countSentSince, sentToAddressSince } = await import("@/server/modules/emails/send-guard.repository");
  const { requestSend } = await import("@/server/modules/emails/outreach.service");
  const { usage } = await import("@/server/modules/billing/billing.service");
  const { GmailApiError } = await import("@/server/integrations/gmail-api");
  const { GmailNotConnected } = await import("@/server/modules/gmail/gmail-errors");

  async function newUser() {
    const id = `t_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: `${id}@test.local` });
    return id;
  }
  const mail = { to: "Friend@Example.test", subject: "Hello", body: "How are you?" };

  beforeEach(() => {
    gmail.fail = null;
    queue.fail = false;
  });
  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("lists an email written from scratch, named by its address", async () => {
    const userId = await newUser();
    await sendNewMail(userId, "Test", mail);
    const [row, ...rest] = await listSent(userId);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ subject: "Hello", companyId: null, companyName: "friend@example.test", threadId: "t1" });
    expect(await listEmails(userId)).toHaveLength(1);
    expect(await findEmailDetail(userId, row.id)).toMatchObject({ body: "How are you?", status: "sent" });
  });

  it("does not count it toward the limits for company emails", async () => {
    const userId = await newUser();
    await sendNewMail(userId, "Test", mail);
    const since = new Date(Date.now() - 3600_000);
    expect(await countSentSince(userId, since, true)).toBe(0);
    expect(await sentToAddressSince(userId, "friend@example.test", since)).toBe(false);
  });

  it("leaves nothing behind when Gmail refuses, and says why", async () => {
    const userId = await newUser();
    gmail.fail = new GmailApiError(500, "down");
    await expect(sendNewMail(userId, "Test", mail)).rejects.toMatchObject({ status: 502 });
    gmail.fail = new GmailNotConnected("send");
    await expect(sendNewMail(userId, "Test", mail)).rejects.toMatchObject({ status: 412, message: "Connect Gmail to send emails." });
    expect(await listEmails(userId)).toEqual([]);
  });

  it("marks a company email not sent and returns the credit when the queue is down", async () => {
    const userId = await newUser();
    const [c] = await db.insert(companies).values({ domain: `${userId}.test`, name: "Acme" }).returning({ id: companies.id });
    const draft = { toAddress: `hr@${userId}.test`, subject: "Hi there", body: "Hello, I would like to apply." };
    const [e] = await db.insert(emails).values({ userId, companyId: c.id, ...draft }).returning({ id: emails.id });
    const before = (await usage(userId)).meters.email.used;
    queue.fail = true;
    await expect(requestSend(userId, e.id, draft)).rejects.toMatchObject({ status: 503, code: "not_queued" });
    expect(await db.query.emails.findFirst({ where: eq(emails.id, e.id) })).toMatchObject({ status: "failed" });
    expect((await usage(userId)).meters.email.used).toBe(before);
    queue.fail = false;
    await expect(requestSend(userId, e.id, draft)).resolves.toEqual({ queued: true });
  });
});
