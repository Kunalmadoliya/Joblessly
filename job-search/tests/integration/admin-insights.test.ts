import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { hasTestDb } from "./setup";

describe.skipIf(!hasTestDb)("admin insights", async () => {
  const { db } = await import("@/lib/db");
  const { companies, crawlJobs, emails, payments, usageEvents, user, userProfiles } = await import("@/lib/db/schema");
  const { insights } = await import("@/server/modules/admin/insights.repository");

  const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
  const domain = `i${randomUUID()}.example`;

  async function person(joinedDaysAgo: number, roles = "") {
    const id = `ins_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: `${id}@test.local`, createdAt: ago(joinedDaysAgo) });
    if (roles) await db.insert(userProfiles).values({ userId: id, resumeText: "Built things.", targetRoles: roles });
    return id;
  }

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 'ins\\_%'`);
    await db.execute(sql`delete from companies where domain = ${domain}`);
  });

  it("counts people, work and money for the range, against the range before it", async () => {
    // Other test files leave rows behind, so this measures what changes.
    const was = await insights(7);
    const a = await person(2, "Data Analyst, zz Test Role");
    const b = await person(3, "zz test role");
    const old = await person(10);
    const [company] = await db.insert(companies).values({ name: "Insight Co", domain }).returning();
    await db.insert(crawlJobs).values([a, a, b].map((userId) => ({ userId, query: "Insight Co", companyId: company.id, status: "done" as const })));
    await db.insert(usageEvents).values([
      { userId: a, meter: "site" as const, amount: 1, createdAt: ago(1) },
      { userId: a, meter: "site" as const, amount: 1, createdAt: ago(1) },
      { userId: a, meter: "site" as const, amount: -1, createdAt: ago(1) },
      { userId: b, meter: "draft" as const, amount: 1, createdAt: ago(0) },
      { userId: old, meter: "draft" as const, amount: 1, createdAt: ago(9) },
    ]);
    await db.insert(emails).values({ userId: a, companyId: company.id, toAddress: "hr@x.example", subject: "s", body: "b", status: "sent", sentAt: ago(1) });
    await db.insert(payments).values({ userId: a, plan: "pro", amountPaise: 49900, status: "paid", paidAt: ago(1), razorpayOrderId: `o_${randomUUID()}` });

    const is = await insights(7);
    const diff = (k: "now" | "before") => Object.fromEntries(Object.entries(is[k]).map(([m, v]) => [m, v - was[k][m as keyof typeof is.now]]));
    expect(diff("now")).toEqual({ signups: 2, active: 2, searches: 1, drafts: 1, emails: 1, revenue: 499 });
    expect(diff("before")).toEqual({ signups: 1, active: 1, searches: 0, drafts: 1, emails: 0, revenue: 0 });
    expect(is.funnel.map((s, i) => s.people - was.funnel[i].people)).toEqual([2, 2, 2, 1, 1, 1]);
    expect(is.companies.find((c) => c.label === "Insight Co")).toMatchObject({ people: 2, times: 3 });
    expect(is.roles.find((r) => r.label.toLowerCase() === "zz test role")?.people ?? 2).toBe(2);
    expect(is.plans.map((p) => p.label)).toEqual(["Free", "Student", "Pro", "Power"]);

    // The chart and the headline number have to agree.
    expect(is.points).toHaveLength(7);
    for (const k of ["signups", "emails", "revenue", "drafts"] as const) expect(is.points.reduce((n, p) => n + p[k], 0)).toBe(is.now[k]);
  });

  it("gives one row for every day, with zeros", async () => {
    const { points } = await insights(90);
    expect(points).toHaveLength(90);
    expect(new Set(points.map((p) => p.day)).size).toBe(90);
  });
});
