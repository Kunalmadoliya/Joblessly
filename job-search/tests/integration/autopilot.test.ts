import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

const state = vi.hoisted(() => ({ sync: true }));
const gmail = vi.hoisted(() => ({ html: "", reads: 0, recent: [] as unknown[] }));
vi.mock("@/server/modules/gmail/gmail.service", async (orig) => ({
  ...(await orig<typeof import("@/server/modules/gmail/gmail.service")>()),
  listRecentInbox: async () => ({ accessToken: "t", items: gmail.recent }),
  readMessageHtml: async () => {
    gmail.reads++;
    return gmail.html;
  },
}));
vi.mock("@/lib/env", async (orig) => {
  const real = await orig<typeof import("@/lib/env")>();
  return { ...real, features: { ...real.features, gmailSync: () => state.sync } };
});
vi.mock("@/server/realtime/publish", () => ({ publish: async () => undefined }));
vi.mock("@/server/inngest/client", () => ({ inngest: { send: async () => undefined } }));

describe.skipIf(!hasTestDb)("job alert autopilot", async () => {
  const { db } = await import("@/lib/db");
  const { entitlements, inboxMessages, jobPostings, user, usageCounters, userProfiles } = await import("@/lib/db/schema");
  const svc = await import("@/server/modules/autopilot/autopilot.service");
  const sites = await import("@/server/modules/autopilot/job-sites.service");
  const { listInbox } = await import("@/server/modules/inbox/inbox.repository");
  const { decide } = await import("@/server/modules/inbox/classify");
  const repo = await import("@/server/modules/autopilot/autopilot.repository");

  const job = (company = "Northwind", role = "Backend Developer") => ({
    role, company, location: "Pune", salaryMin: null, salaryMax: null, salaryPeriod: null, experienceMin: 0, experienceMax: 2, jobUrl: null,
  });

  async function setup(plan: "free" | "pro" = "pro", enabled = true) {
    const userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.local` });
    if (plan !== "free") await db.insert(entitlements).values({ userId, plan, periodEnd: new Date(Date.now() + 30 * 86_400_000) });
    await repo.saveSettings(userId, { enabled, portals: ["naukri"], minScore: 0, dailyCap: 30 });
    await db.insert(userProfiles).values({ userId, resumeText: "Built a billing dashboard used by 40 shops." });
    return userId;
  }

  const ALERT_HTML = [["Backend Developer", "Northwind", "a1"], ["Python Developer", "Fabrikam", "b2"]]
    .map(([role, company, jk]) => `<table><tr><td><a href="https://in.indeed.com/viewjob?jk=${jk}">${role}</a><p>${company}</p><p>Pune, Maharashtra</p></td></tr></table>`)
    .join("");
  const alertMail = async (userId: string, fromDomain: string, category: "job_alert" | "company_reply" | "noise" = "job_alert", subject = "New jobs") => {
    const gmailMessageId = `m${randomUUID().replaceAll("-", "").slice(0, 16)}`;
    await db.insert(inboxMessages).values({ userId, gmailMessageId, gmailThreadId: "t1", fromAddress: `jobs@${fromDomain}`, fromDomain, subject, snippet: "", receivedAt: new Date(), category, decidedBy: "rules" });
    return gmailMessageId;
  };

  it("lists the companies in an old alert with the automatic mode off, and reads Gmail only once", async () => {
    const userId = await setup("pro", false);
    const id = await alertMail(userId, "jobalert.indeed.com");
    gmail.html = ALERT_HTML;
    gmail.reads = 0;
    const first = await svc.openAlert(userId, id);
    expect(first.site).toBe("Indeed");
    expect(first.items.map((j) => j.companyName).sort()).toEqual(["Fabrikam", "Northwind"]);
    expect((await svc.openAlert(userId, id)).items).toHaveLength(2);
    expect(gmail.reads).toBe(1);
    const again = await svc.openAlert(userId, await alertMail(userId, "match.indeed.com"));
    expect(again.items.map((j) => j.id).sort()).toEqual(first.items.map((j) => j.id).sort());
    expect(await db.select().from(usageCounters).where(eq(usageCounters.userId, userId))).toEqual([]);
  });

  it("only opens the person's own job alerts, on a paid plan, and not without one", async () => {
    const userId = await setup("pro", false);
    await expect(svc.openAlert(await setup("pro", false), await alertMail(userId, "indeed.com"))).rejects.toMatchObject({ status: 404 });
    await expect(svc.openAlert(userId, await alertMail(userId, "indeed.com", "company_reply"))).rejects.toMatchObject({ status: 404 });
    const free = await setup("free", false);
    await expect(svc.openAlert(free, await alertMail(free, "indeed.com"))).rejects.toMatchObject({ status: 402, code: "feature_locked" });
  });

  it("files mail from job sites we know that was set aside before, and leaves company replies alone", async () => {
    const userId = await setup("pro", false);
    const aside = await alertMail(userId, "unstop.news", "noise");
    await alertMail(userId, "mail.jobslooker.com", "noise");
    const reply = await alertMail(userId, "unstop.com", "company_reply");
    await alertMail(userId, "notunstop.news", "noise");
    expect(await sites.refileKnownSites(userId)).toBe(2);
    const list = await listInbox(userId, "alerts");
    expect(list.map((a) => a.fromDomain).sort()).toEqual(["mail.jobslooker.com", "unstop.news"]);
    expect(list.every((a) => a.isNew)).toBe(true);
    expect(list.some((a) => a.messageId === reply)).toBe(false);

    gmail.html = ALERT_HTML.replaceAll("</table>", "<p>Apply now</p></table>");
    const opened = await svc.openAlert(userId, aside);
    expect(opened.site).toBe("Unstop");
    expect((await listInbox(userId, "alerts")).find((a) => a.messageId === aside)?.isNew).toBe(false);
  });

  it("adds any other job site, finds its older alerts, and lets go of it again", async () => {
    const userId = await setup("pro", false);
    await alertMail(userId, "news.hirefast.example", "noise");
    await alertMail(userId, "shop.example", "noise", "Big sale this week");
    expect((await sites.listJobSites(userId)).found).toEqual([{ domain: "hirefast.example", name: "Hirefast", emails: 1 }]);

    gmail.recent = ["hirefast.example", "nothirefast.example"].map((fromDomain, i) => ({ id: `old${i}${randomUUID().slice(0, 8)}`, threadId: "t", from: "", fromAddress: `a@${fromDomain}`, fromDomain, subject: "3 new jobs", snippet: "", receivedAt: new Date(Date.now() - 9 * 86_400_000), labelIds: ["INBOX"], headers: {} }));
    expect(await sites.addJobSite(userId, "https://www.hirefast.example/jobs?x=1")).toEqual({ domain: "hirefast.example", name: "Hirefast", alerts: 2 });
    const list = await listInbox(userId, "alerts");
    expect(list.map((a) => [a.fromDomain, a.isNew])).toEqual([["news.hirefast.example", true], ["hirefast.example", false]]);
    expect(await sites.listJobSites(userId)).toEqual({ added: [{ domain: "hirefast.example", name: "Hirefast" }], found: [] });

    const mail = { id: "n1", threadId: "t-none", from: "a", fromAddress: "a@news.hirefast.example", fromDomain: "news.hirefast.example", subject: "Jobs", snippet: "", receivedAt: new Date(), labelIds: ["CATEGORY_PROMOTIONS"], headers: {} };
    expect((await decide(userId, mail, async () => "")).category).toBe("job_alert");
    await sites.removeJobSite(userId, "hirefast.example");
    expect(await listInbox(userId, "alerts")).toEqual([]);
    expect((await decide(userId, mail, async () => "")).category).toBe("noise");
  });

  it("says why a site can't be added", async () => {
    const userId = await setup("pro", false);
    for (const bad of ["unstop jobs", "co.in", "me@gmail.com", "greenhouse.io"]) await expect(sites.addJobSite(userId, bad)).rejects.toMatchObject({ status: 400 });
    await expect(sites.addJobSite(await setup("free", false), "jobaaj.com")).rejects.toMatchObject({ status: 402 });
  });

  it("writes nothing by itself until there is a resume", async () => {
    const userId = await setup();
    await db.update(userProfiles).set({ resumeText: "" }).where(eq(userProfiles.userId, userId));
    const [id] = await svc.saveAlertJobs(userId, `m_${randomUUID()}`, "naukri", [job()], "parser");
    expect(await svc.claimJob(userId, id)).toMatchObject({ go: false, reason: expect.stringContaining("resume") });
  });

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
    await svc.failJob(userId, id, "test");
    const after = await db.select().from(usageCounters).where(eq(usageCounters.userId, userId));
    expect(after.every((c) => c.count === 0)).toBe(true);
    expect((await repo.findPosting(userId, id))?.status).toBe("failed");
  });

  it("stops at the kill switch", async () => {
    const userId = await setup("pro", false);
    const [id] = await svc.saveAlertJobs(userId, `m_${randomUUID()}`, "naukri", [job()], "parser");
    expect(await svc.claimJob(userId, id)).toEqual({ go: false, reason: "Job Alert Autopilot is off." });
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
    expect(claim.go === false && claim.reason).toMatch(/all 25 Job Alert Autopilot jobs/);
  });

  it("skips when out of draft credits, and returns the search credit", async () => {
    const userId = await setup();
    for (let i = 0; i < 40; i++) {
      await (await import("@/server/modules/billing/billing.service")).reserve(userId, "draft");
    }
    const [id] = await svc.saveAlertJobs(userId, `m_${randomUUID()}`, "naukri", [job()], "parser");
    expect(await svc.claimJob(userId, id)).toEqual({ go: false, reason: "You're out of AI drafts." });
    const site = (await db.select().from(usageCounters).where(eq(usageCounters.userId, userId))).find((c) => c.periodKey.startsWith("site:"));
    expect(site?.count ?? 0).toBe(0);
  });
});
