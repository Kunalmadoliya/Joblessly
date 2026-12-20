import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { hasTestDb } from "./setup";

// Real Postgres: these check the guarantees billing relies on under concurrency.
describe.skipIf(!hasTestDb)("billing credits", async () => {
  const { db } = await import("@/lib/db");
  const { companies, creditReservations, emails, entitlements, pipelineEntries, usageCounters, user } = await import("@/lib/db/schema");
  const emailsRepo = await import("@/server/modules/emails/emails.repository");
  const billing = await import("@/server/modules/billing/billing.service");
  const { FREE_REGENERATIONS, PLANS } = await import("@/lib/billing/plans");

  const FREE_DRAFTS = PLANS.free.limits.draft;

  async function newUser() {
    const id = `t_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: `${id}@test.local` });
    return id;
  }
  const draftsUsed = async (userId: string) => (await billing.usage(userId)).meters.draft.used;
  const statuses = async (userId: string) =>
    (await db.select({ status: creditReservations.status }).from(creditReservations).where(eq(creditReservations.userId, userId))).map((r) => r.status).sort();

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("never lets concurrent requests take more credits than the plan allows", async () => {
    const userId = await newUser();
    const attempts = FREE_DRAFTS * 5;
    const keys = await Promise.all(Array.from({ length: attempts }, () => billing.reserve(userId, "draft")));
    const granted = keys.filter((k): k is string => k !== null);
    expect(granted).toHaveLength(FREE_DRAFTS);
    expect(new Set(granted).size).toBe(FREE_DRAFTS);
    expect(await draftsUsed(userId)).toBe(FREE_DRAFTS);
    expect(await statuses(userId)).toEqual(Array(FREE_DRAFTS).fill("reserved"));
  });

  it("gives Free credits once, and counts email per day on its own", async () => {
    const userId = await newUser();
    await billing.reserve(userId, "email");
    await billing.reserve(userId, "draft");
    const u = await billing.usage(userId);
    expect(u).toMatchObject({ plan: "free", window: "once", resetsAt: null });
    expect(u.meters.draft).toMatchObject({ used: 1, resetsAt: null });
    expect(u.meters.email.used).toBe(1);
    expect(u.meters.email.limit).toBe(PLANS.free.limits.email);
    expect(new Date(u.meters.email.resetsAt!).getTime()).toBeGreaterThan(Date.now());
  });

  it("refunds a credit only once, even when the refund runs twice", async () => {
    const userId = await newUser();
    const key = await billing.reserve(userId, "draft");
    await billing.reserve(userId, "draft");
    expect(await draftsUsed(userId)).toBe(2);

    await Promise.all([billing.refund(userId, key!), billing.refund(userId, key!)]);
    await billing.refund(userId, key!);
    expect(await draftsUsed(userId)).toBe(1);
    expect(await statuses(userId)).toEqual(["released", "reserved"]);
  });

  it("doesn't refund a credit that was committed", async () => {
    const userId = await newUser();
    const key = await billing.reserve(userId, "draft");
    await billing.commit(userId, key);
    await billing.refund(userId, key!);
    expect(await draftsUsed(userId)).toBe(1);
    expect(await statuses(userId)).toEqual(["committed"]);
  });

  it("won't let one user refund another user's reservation", async () => {
    const owner = await newUser();
    const other = await newUser();
    const key = await billing.reserve(owner, "draft");
    await billing.refund(other, key!);
    expect(await draftsUsed(owner)).toBe(1);
  });

  it("frees credits for new work after a refund", async () => {
    const userId = await newUser();
    const keys = await Promise.all(Array.from({ length: FREE_DRAFTS }, () => billing.reserve(userId, "draft")));
    expect(await billing.reserve(userId, "draft")).toBeNull();
    await billing.refund(userId, keys[0]!);
    expect(await billing.reserve(userId, "draft")).not.toBeNull();
  });

  it("throws a 402 with a clear message when the user is out of credits", async () => {
    const userId = await newUser();
    for (let i = 0; i < FREE_DRAFTS; i++) await billing.spend(userId, "draft");
    await expect(billing.spend(userId, "draft")).rejects.toMatchObject({ status: 402, code: "quota_exceeded" });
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
    await billing.reserve(userId, "draft");
    await billing.reserve(userId, "draft");
    const [counter] = await db.select().from(usageCounters).where(eq(usageCounters.userId, userId));
    await billing.refund(userId, counter.periodKey);
    expect(await draftsUsed(userId)).toBe(1);
  });

  // ---- Units split: drafts, resume scans, searches ----

  it("keeps drafts and resume scans as separate pools", async () => {
    const userId = await newUser();
    for (let i = 0; i < FREE_DRAFTS; i++) await billing.spend(userId, "draft");
    await expect(billing.spend(userId, "draft")).rejects.toMatchObject({ status: 402 });
    // Out of drafts, but resume scans and searches are untouched.
    expect(await billing.reserve(userId, "resume_scan")).not.toBeNull();
    expect(await billing.reserve(userId, "site")).not.toBeNull();
    const u = await billing.usage(userId);
    expect(u.meters.resume_scan).toMatchObject({ used: 1, limit: PLANS.free.limits.resume_scan });
    expect(u.meters.site.used).toBe(1);
  });

  it("never lets concurrent resume scans pass the plan limit", async () => {
    const userId = await newUser();
    const limit = PLANS.free.limits.resume_scan;
    const keys = await Promise.all(Array.from({ length: limit * 5 }, () => billing.reserve(userId, "resume_scan")));
    expect(keys.filter(Boolean)).toHaveLength(limit);
  });

  it("refunds a resume scan when its work fails", async () => {
    const userId = await newUser();
    const key = await billing.spend(userId, "resume_scan");
    await billing.refund(userId, key);
    expect((await billing.usage(userId)).meters.resume_scan.used).toBe(0);
  });

  it("uses the new plan's amounts as soon as a pass is bought", async () => {
    const userId = await newUser();
    await db.insert(entitlements).values({ userId, plan: "pro", periodEnd: new Date(Date.now() + 30 * 86_400_000) });
    const u = await billing.usage(userId);
    expect(u.meters.draft.limit).toBe(40);
    expect(u.meters.resume_scan.limit).toBe(10);
    expect(u.meters.email.limit).toBe(60);
    expect(u.importRows).toBe(50);
  });

  // ---- Free draft rewrites ----

  async function openDraft(userId: string) {
    const [c] = await db.insert(companies).values({ domain: `${userId}.test`, name: "Acme" }).returning({ id: companies.id });
    const [e] = await db.insert(emails).values({ userId, companyId: c.id, toAddress: "hr@acme.test", subject: "Hi", body: "Hello" }).returning({ id: emails.id });
    return e.id;
  }

  it("gives exactly 3 free rewrites of a draft, even under parallel requests", async () => {
    const userId = await newUser();
    const emailId = await openDraft(userId);
    const claims = await Promise.all(Array.from({ length: 10 }, () => emailsRepo.claimFreeRegeneration(userId, emailId, FREE_REGENERATIONS)));
    expect(claims.filter(Boolean)).toHaveLength(FREE_REGENERATIONS);
    expect(await emailsRepo.claimFreeRegeneration(userId, emailId, FREE_REGENERATIONS)).toBe(false);
  });

  it("gives a free rewrite back when its run fails", async () => {
    const userId = await newUser();
    const emailId = await openDraft(userId);
    for (let i = 0; i < FREE_REGENERATIONS; i++) await emailsRepo.claimFreeRegeneration(userId, emailId, FREE_REGENERATIONS);
    await emailsRepo.returnFreeRegeneration(userId, emailId);
    expect(await emailsRepo.claimFreeRegeneration(userId, emailId, FREE_REGENERATIONS)).toBe(true);
  });

  it("won't count a rewrite on another user's draft", async () => {
    const owner = await newUser();
    const other = await newUser();
    const emailId = await openDraft(owner);
    expect(await emailsRepo.claimFreeRegeneration(other, emailId, FREE_REGENERATIONS)).toBe(false);
  });

  // ---- Saved companies and plan features ----

  it("stops adding companies when the list is full, but a saved company still fits", async () => {
    const userId = await newUser();
    const cap = PLANS.free.savedCompanies!;
    const rows = await db
      .insert(companies)
      .values(Array.from({ length: cap }, (_, i) => ({ domain: `${userId}-${i}.test`, name: `C${i}` })))
      .returning({ id: companies.id });
    await db.insert(pipelineEntries).values(rows.map((r) => ({ userId, companyId: r.id })));

    expect(await billing.savedCompaniesRoom(userId)).toBe(0);
    await expect(billing.assertRoomForCompany(userId)).rejects.toMatchObject({ status: 402, code: billing.SAVED_COMPANIES_FULL });
    expect(await billing.savedCompaniesRoom(userId, rows[0].id)).toBeGreaterThan(0);
  });

  it("puts no cap on Power's saved companies", async () => {
    const userId = await newUser();
    await db.insert(entitlements).values({ userId, plan: "power", periodEnd: new Date(Date.now() + 30 * 86_400_000) });
    expect(await billing.savedCompaniesRoom(userId)).toBeNull();
  });

  it("checks plan features on the server", async () => {
    const freeUser = await newUser();
    await expect(billing.requireFeature(freeUser, "replyTracking", "Reply tracking")).rejects.toMatchObject({ status: 402, code: "feature_locked" });
    const proUser = await newUser();
    await db.insert(entitlements).values({ userId: proUser, plan: "pro", periodEnd: new Date(Date.now() + 30 * 86_400_000) });
    await expect(billing.requireFeature(proUser, "autoFollowUp", "Auto follow-up")).resolves.toBeUndefined();
    expect(await billing.hasFeature(proUser, "csvExport")).toBe(false);
  });
});
