import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

vi.mock("@/lib/env", async (orig) => {
  const real = await orig<typeof import("@/lib/env")>();
  return { ...real, features: { ...real.features, openai: () => false } };
});

describe.skipIf(!hasTestDb)("company directory and teaser", async () => {
  const { db } = await import("@/lib/db");
  const { companies, contacts, entitlements, teaserEvents, user, userProfiles } = await import("@/lib/db/schema");
  const svc = await import("@/server/modules/directory/directory.service");
  const repo = await import("@/server/modules/directory/directory.repository");
  const tag = randomUUID().slice(0, 8);
  const realValues: string[] = [];

  async function makeUser(plan: "free" | "pro") {
    const userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.local`, emailVerified: true });
    if (plan === "pro") await db.insert(entitlements).values({ userId, plan, periodEnd: new Date(Date.now() + 30 * 86_400_000) });
    await db.insert(userProfiles).values({ userId, targetRoles: `zorbtech${tag}` }).onConflictDoNothing();
    return userId;
  }
  async function makeCompany(i: number, extra: Partial<typeof contacts.$inferInsert> = {}) {
    const domain = `dir${tag}${i}.test`;
    const [c] = await db
      .insert(companies)
      .values({ domain, name: `Dir Co ${i}`, summary: `We build zorbtech${tag} software`, crawlStatus: "done", lastCrawledAt: new Date() })
      .returning({ id: companies.id });
    const email = `hr@${domain}`;
    const phone = `+91 98${String(10000000 + i).slice(-8)}`;
    realValues.push(email, phone, `priya@${domain}`);
    await db.insert(contacts).values([
      { companyId: c.id, kind: "email", value: email, source: "pattern", ...extra },
      { companyId: c.id, kind: "phone", value: phone, source: "crawled", sourceUrl: `https://${domain}/contact`, ...extra },
      { companyId: c.id, kind: "email", value: `priya@${domain}`, source: "import" },
    ]);
    return { id: c.id, domain };
  }

  afterAll(async () => {
    await db.execute(sql`delete from companies where domain like ${`dir${tag}%`}`);
    await db.execute(sql`delete from directory_takedowns where domain like ${`dir${tag}%`}`);
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("hides the teaser with fewer than 5 real matches", async () => {
    const userId = await makeUser("free");
    for (let i = 0; i < 4; i++) await makeCompany(i);
    expect(await svc.teaser(userId)).toEqual({ show: false });
  });

  it("shows at most 3 masked cards, and no real contact value anywhere in the response", async () => {
    const userId = await makeUser("free");
    for (let i = 4; i < 8; i++) await makeCompany(i);
    const res = await svc.teaser(userId);
    expect(res.show).toBe(true);
    if (!res.show) return;
    expect(res.cards.length).toBeLessThanOrEqual(3);
    expect(res.companies).toBeGreaterThanOrEqual(5);
    const json = JSON.stringify(res);
    for (const v of realValues) {
      expect(json).not.toContain(v);
      expect(json).not.toContain(v.replace(/\D/g, ""));
    }
    expect(json).not.toMatch(/priya/);
    for (const c of res.cards) expect(c.masked).toMatch(/\*|•/);
  });

  it("doesn't show the teaser to Pro, who get the directory instead", async () => {
    const pro = await makeUser("pro");
    expect(await svc.teaser(pro)).toEqual({ show: false });
    const rec = await svc.recommended(pro);
    expect(rec.items.length).toBeGreaterThan(0);
    for (const item of rec.items) expect(item.emails).toBeLessThanOrEqual(1);
  });

  it("keeps the directory for Pro and Power", async () => {
    const free = await makeUser("free");
    await expect(svc.recommended(free)).rejects.toMatchObject({ status: 402, code: "feature_locked" });
  });

  it("adds a company without a credit, once", async () => {
    const pro = await makeUser("pro");
    const c = await makeCompany(20);
    await svc.addFromDirectory(pro, c.id);
    await expect(svc.addFromDirectory(pro, c.id)).rejects.toMatchObject({ code: "already_added" });
  });

  it("honours a takedown: contacts removed and never saved again", async () => {
    const c = await makeCompany(30);
    const owner = `t_${randomUUID()}`;
    await db.insert(user).values({ id: owner, name: "Owner", email: `ceo@${c.domain}`, emailVerified: true });
    expect(await svc.requestTakedown(owner, c.domain, "")).toMatchObject({ status: "honored" });
    const rows = await db.select().from(contacts).where(eq(contacts.companyId, c.id));
    expect(rows.every((r) => r.status === "removed")).toBe(true);
    const { saveContacts } = await import("@/server/modules/companies/companies.repository");
    await saveContacts(c.id, [{ kind: "email", value: `jobs@${c.domain}`, source: "crawled", confidence: 80 }]);
    expect((await db.select().from(contacts).where(eq(contacts.companyId, c.id))).some((r) => r.value.startsWith("jobs@"))).toBe(false);
  });

  it("stops calling an email guessed once a page lists it, and keeps it that way", async () => {
    const c = await makeCompany(32);
    const value = `info@${c.domain}`;
    const { saveContacts } = await import("@/server/modules/companies/companies.repository");
    const source = async () => (await db.select().from(contacts).where(eq(contacts.companyId, c.id))).find((r) => r.value === value)?.source;
    await saveContacts(c.id, [{ kind: "email", value, source: "pattern", confidence: 25 }]);
    expect(await source()).toBe("pattern");
    await saveContacts(c.id, [{ kind: "email", value, source: "crawled", confidence: 65 }]);
    expect(await source()).toBe("crawled");
    await saveContacts(c.id, [{ kind: "email", value, source: "pattern", confidence: 25 }]);
    expect(await source()).toBe("crawled");
  });

  it("queues a stranger's takedown for review", async () => {
    const c = await makeCompany(31);
    const someone = await makeUser("free");
    expect(await svc.requestTakedown(someone, c.domain, "")).toMatchObject({ status: "pending" });
  });

  it("marks a contact stale after two failed sends", async () => {
    const c = await makeCompany(40);
    await repo.recordSendFailure(`HR@${c.domain}`);
    await repo.recordSendFailure(`hr@${c.domain}`);
    const [row] = await db.select().from(contacts).where(eq(contacts.value, `hr@${c.domain}`));
    expect(row).toMatchObject({ status: "stale", bounceCount: 2 });
  });

  it("records teaser events", async () => {
    const userId = await makeUser("free");
    await svc.trackTeaser(userId, "upgrade_clicked");
    expect(await db.select().from(teaserEvents).where(eq(teaserEvents.userId, userId))).toHaveLength(1);
  });
});
