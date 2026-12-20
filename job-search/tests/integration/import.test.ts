import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

// Real Postgres; Inngest, Redis rate limits and realtime events are faked.
const sent = vi.hoisted(() => [] as { name: string; id?: string; data: Record<string, unknown> }[]);
vi.mock("@/server/inngest/client", () => ({
  inngest: {
    send: async (e: { name: string; id?: string; data: Record<string, unknown> }) => {
      sent.push(e);
      return { ids: [] };
    },
  },
}));
vi.mock("@/server/cache/rate-limit", () => ({ rateLimit: async () => undefined }));
vi.mock("@/server/realtime/publish", () => ({ publish: async () => undefined }));

describe.skipIf(!hasTestDb)("spreadsheet import", async () => {
  const { db } = await import("@/lib/db");
  const { backgroundRuns, companies, crawlJobs, pipelineEntries, user } = await import("@/lib/db/schema");
  const imp = await import("@/server/modules/import/import.service");
  const billing = await import("@/server/modules/billing/billing.service");
  const { PLANS } = await import("@/lib/billing/plans");

  const tag = randomUUID().slice(0, 8);
  const dom = (name: string) => `${name}-${tag}.test`;

  async function newUser() {
    const id = `t_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: `${id}@test.local` });
    return id;
  }
  const file = (lines: string[]) => new File([lines.join("\n")], "list.csv", { type: "text/csv" });

  /** What the import-sheet function does, step by step. */
  async function runImport(userId: string, runId: string) {
    const chunks = await imp.startImport(userId, runId);
    const parts = [];
    for (let i = 0; i < chunks; i++) parts.push(await imp.importChunk(userId, runId, i));
    await imp.finishImport(userId, runId, parts);
    return (await db.select().from(backgroundRuns).where(eq(backgroundRuns.id, runId)))[0];
  }
  const siteUsed = async (userId: string) => (await billing.usage(userId)).meters.site.used;
  const crawlCount = async (userId: string) => (await db.select().from(crawlJobs).where(eq(crawlJobs.userId, userId))).length;
  const crawlEvents = () => sent.filter((e) => e.name === "crawl/company.requested");

  beforeEach(() => {
    sent.length = 0;
  });

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
    await db.execute(sql`delete from companies where domain like ${`%-${tag}.test`}`);
  });

  it("imports in the background and reports what it did", async () => {
    const userId = await newUser();
    const { runId } = await imp.requestImport(userId, file(["Company,Domain,Notes", `Acme,${dom("acme")},warm lead`, `Acme again,${dom("acme")},`, "Nameonly Ltd,,", "Bad,,", "Bad,,"]));
    expect(sent).toEqual([expect.objectContaining({ name: "import/sheet.requested", id: `import-${runId}` })]);

    const run = await runImport(userId, runId);
    expect(run.status).toBe("done");
    // Acme twice (one entry, one crawl), Nameonly looked up by name, Bad repeated (one lookup).
    expect(run.result).toEqual({ added: 2, queued: 3, skipped: [] });
    expect(await crawlCount(userId)).toBe(3);
    expect(await siteUsed(userId)).toBe(3);
    expect(crawlEvents().every((e) => typeof e.data.credit === "string")).toBe(true);

    const [entry] = await db
      .select({ notes: pipelineEntries.notes })
      .from(pipelineEntries)
      .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
      .where(and(eq(pipelineEntries.userId, userId), eq(companies.domain, dom("acme"))));
    expect(entry.notes).toBe("warm lead");
  });

  it("never doubles entries, crawls or credits when a chunk runs again", async () => {
    const userId = await newUser();
    const { runId } = await imp.requestImport(userId, file(["Company,Domain", `One,${dom("one")}`, `Two,${dom("two")}`, "Byname,"]));
    sent.length = 0;
    await imp.startImport(userId, runId);
    await imp.importChunk(userId, runId, 0);
    const firstEvents = crawlEvents().map((e) => e.id);
    await imp.importChunk(userId, runId, 0); // a retried step

    expect(await crawlCount(userId)).toBe(3);
    expect(await siteUsed(userId)).toBe(3);
    expect((await db.select().from(pipelineEntries).where(eq(pipelineEntries.userId, userId))).length).toBe(2);
    // The repeat re-sends the same events (Inngest drops them by id), with the same credits.
    expect(crawlEvents().map((e) => e.id)).toEqual([...firstEvents, ...firstEvents]);
    const credits = crawlEvents().map((e) => e.data.credit);
    expect(credits.slice(3)).toEqual(credits.slice(0, 3));
  });

  it("doesn't crawl or charge for a company that's already read or being read", async () => {
    const userId = await newUser();
    await db.insert(companies).values([
      { domain: dom("done"), name: "Done", crawlStatus: "done" },
      { domain: dom("busy"), name: "Busy", crawlStatus: "crawling" },
    ]);
    const { runId } = await imp.requestImport(userId, file(["Company,Domain", `Done,${dom("done")}`, `Busy,${dom("busy")}`]));
    const run = await runImport(userId, runId);
    expect(run.result).toEqual({ added: 2, queued: 0, skipped: [] });
    expect(await siteUsed(userId)).toBe(0);
  });

  it("adds rows but explains it when company searches run out", async () => {
    const userId = await newUser();
    const limit = PLANS.free.limits.site;
    const lines = ["Company,Domain", ...Array.from({ length: limit + 2 }, (_, i) => `C${i},${dom(`c${i}`)}`)];
    const { runId } = await imp.requestImport(userId, file(lines));
    const run = await runImport(userId, runId);
    const result = run.result as { added: number; queued: number; skipped: { reason: string }[] };
    expect(result.added).toBe(Math.min(limit + 2, PLANS.free.bulkImport));
    expect(result.queued).toBe(limit);
    expect(result.skipped.length).toBeGreaterThan(0);
    expect(result.skipped.every((s) => /no company searches left|imports \d+ rows/.test(s.reason))).toBe(true);
  });

  it("rejects an unreadable sheet at once, before starting anything", async () => {
    const userId = await newUser();
    await expect(imp.requestImport(userId, file(["Firm,Phone", "Acme,1"]))).rejects.toMatchObject({ status: 400, code: "bad_sheet" });
    expect(sent).toHaveLength(0);
  });
});
