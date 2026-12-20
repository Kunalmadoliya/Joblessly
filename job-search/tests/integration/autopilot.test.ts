import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

const state = vi.hoisted(() => ({ sync: true }));
vi.mock("@/lib/env", async (orig) => {
  const real = await orig<typeof import("@/lib/env")>();
  return { ...real, features: { ...real.features, gmailSync: () => state.sync } };
});
vi.mock("@/server/realtime/publish", () => ({ publish: async () => undefined }));
vi.mock("@/server/inngest/client", () => ({ inngest: { send: async () => undefined } }));

describe.skipIf(!hasTestDb)("job alert autopilot", async () => {
  const { db } = await import("@/lib/db");
  const { entitlements, jobPostings, user, usageCounters } = await import("@/lib/db/schema");
  const svc = await import("@/server/modules/autopilot/autopilot.service");
  const repo = await import("@/server/modules/autopilot/autopilot.repository");

  const job = (company = "Northwind", role = "Backend Developer") => ({
    role, company, location: "Pune", salaryMin: null, salaryMax: null, salaryPeriod: null, experienceMin: 0, experienceMax: 2, jobUrl: null,
  });

  async function setup(plan: "free" | "pro" = "pro", enabled = true) {
    const userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.local` });
    if (plan !== "free") await db.insert(entitlements).values({ userId, plan, periodEnd: new Date(Date.now() + 30 * 86_400_000) });
    await repo.saveSettings(userId, { enabled, portals: ["naukri"], minScore: 0, dailyCap: 30 });
    return userId;
  }

  beforeEach(() => {
    state.sync = true;
  });
  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("keeps one copy of a job and processes an alert once", async () => {
    const userId = await setup();
    const msg = `m_${randomUUID()}`;
    const ids = await svc.saveAlertJobs(userId, msg, "naukri", [job(), job("Fabrikam Pvt Ltd", "Python Developer"), job()], "parser");
    expect(ids).toHaveLength(2);
    expect(await svc.saveAlertJobs(userId, msg, "naukri", [job("Other")], "parser")).toEqual([]);
    expect(await svc.saveAlertJobs(userId, `m_${randomUUID()}`, "naukri", [job()], "parser")).toEqual([]);
  });

  it("takes 1 search and 1 draft credit per job", async () => {
    const userId = await setup();
    const [id] = await svc.saveAlertJobs(userId, `m_${randomUUID()}`, "naukri", [job()], "parser");
    const claim = await svc.claimJob(userId, id);
    expect(claim.go).toBe(true);
    const counters = await db.select().from(usageCounters).where(eq(usageCounters.userId, userId));
    expect(counters.map((c) => c.count).sort()).toEqual([1, 1]);
    // Failing gives both back.
    await svc.failJob(userId, id, "test");
    const after = await db.select().from(usageCounters).where(eq(usageCounters.userId, userId));
    expect(after.every((c) => c.count === 0)).toBe(true);
    expect((await repo.findPosting(userId, id))?.status).toBe("failed");
  });

  it("stops at the kill switch", async () => {
    const userId = await setup("pro", false);
    const [id] = await svc.saveAlertJobs(userId, `m_${randomUUID()}`, "naukri", [job()], "parser");
    expect(await svc.claimJob(userId, id)).toEqual({ go: false, reason: "Autopilot is off." });
    expect((await repo.findPosting(userId, id))?.status).toBe("skipped");
  });

  it("does nothing on a plan without Autopilot or with the flag off", async () => {
    const free = await setup("free");
    expect(await svc.activeAutopilot(free)).toBeNull();
    const pro = await setup();
    state.sync = false;
    expect(await svc.activeAutopilot(pro)).toBeNull();
  });

  it("stops at the plan's 25 jobs a month", async () => {
    const userId = await setup();
    const now = new Date();
    await db.insert(jobPostings).values(
      Array.from({ length: 25 }, (_, i) => ({ userId, portal: "naukri" as const, role: "R", companyName: `C${i}`, dedupeHash: `h${i}`, status: "drafted" as const, processedAt: now })),
    );
    const [id] = await svc.saveAlertJobs(userId, `m_${randomUUID()}`, "naukri", [job()], "parser");
    const claim = await svc.claimJob(userId, id);
    expect(claim).toMatchObject({ go: false });
    expect(claim.go === false && claim.reason).toMatch(/all 25 Autopilot jobs/);
  });

  it("skips when out of draft credits, and returns the search credit", async () => {
    const userId = await setup();
    for (let i = 0; i < 40; i++) {
      // Use up the Pro plan's 40 drafts.
      await (await import("@/server/modules/billing/billing.service")).reserve(userId, "draft");
    }
    const [id] = await svc.saveAlertJobs(userId, `m_${randomUUID()}`, "naukri", [job()], "parser");
    expect(await svc.claimJob(userId, id)).toEqual({ go: false, reason: "You're out of AI drafts." });
    const site = (await db.select().from(usageCounters).where(eq(usageCounters.userId, userId))).find((c) => c.periodKey.startsWith("site:"));
    expect(site?.count ?? 0).toBe(0);
  });
});
