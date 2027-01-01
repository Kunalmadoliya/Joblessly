import { describe, expect, it } from "vitest";
import { creditUnits, LIVE_FEATURES, PLANS, planPoints } from "@/lib/billing/plans";

describe("plan matrix", () => {
  it.each([
    ["free", { site: 10, draft: 3, resume_scan: 2, email: 10 }, 50, 10],
    ["student", { site: 30, draft: 15, resume_scan: 5, email: 30 }, 200, 25],
    ["pro", { site: 80, draft: 40, resume_scan: 10, email: 60 }, 500, 50],
    ["power", { site: 150, draft: 80, resume_scan: 20, email: 100 }, null, 100],
  ] as const)("gives %s the agreed limits", (id, limits, saved, bulk) => {
    expect(PLANS[id].limits).toEqual(limits);
    expect(PLANS[id].savedCompanies).toBe(saved);
    expect(PLANS[id].bulkImport).toBe(bulk);
    expect(PLANS[id].hourlySendCap).toBe(15);
  });

  it("keeps the directory to Pro and Power, and Job Alert Autopilot to paid plans", () => {
    expect([PLANS.free, PLANS.student].every((p) => !p.features.directoryAccess && p.directoryAddsPerMonth === 0)).toBe(true);
    expect([PLANS.free.autopilotJobs, PLANS.student.autopilotJobs]).toEqual([0, 10]);
    expect(PLANS.pro).toMatchObject({ autopilotJobs: 25, directoryAddsPerMonth: 100, features: { directoryAccess: true, autoFollowUp: true } });
    expect(PLANS.power).toMatchObject({ autopilotJobs: 60, directoryAddsPerMonth: 300, features: { csvExport: true, priority: true } });
    expect(PLANS.student.features.replyTracking).toBe(true);
    expect(PLANS.free.features.replyTracking).toBe(false);
  });
});

describe("pricing copy", () => {
  it("never says 'AI actions' and names each unit with its number", () => {
    for (const p of Object.values(PLANS)) {
      const text = planPoints(p).join("\n");
      expect(text).not.toMatch(/AI action/i);
      expect(text).toContain(`${p.limits.draft} AI email drafts`);
      expect(text).toContain(`${p.limits.resume_scan} resume scans`);
      expect(text).toContain("phone numbers and HR emails");
    }
  });

  it("doesn't promise features that aren't live yet", () => {
    if (LIVE_FEATURES.size > 0) return;
    const all = [...Object.values(PLANS).flatMap(planPoints), ...creditUnits().map((u) => u.unit)].join("\n");
    expect(all).not.toMatch(/Autopilot|follow-up|Reply tracking|CSV export|Priority/i);
  });
});
