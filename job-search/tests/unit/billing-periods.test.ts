import {describe, expect, it} from "vitest";
import {planFromDb} from "@/lib/billing/plans";
import {
  billingPeriod,
  counterKey,
  effectivePlan,
  meterOfCounterKey,
  NO_EXTRAS,
  periodCounterKey,
} from "@/server/modules/billing/periods";

const at = (iso: string) => new Date(iso);
const now = at("2026-12-17T10:00:00Z");
const free = {plan: "free" as const, periodEnd: null, extras: NO_EXTRAS};
const forGood = {plan: "power" as const, periodEnd: null, extras: NO_EXTRAS};

describe("effectivePlan", () => {
  it("treats a user with no entitlement as free", () => {
    expect(effectivePlan(null, now).plan).toBe("free");
  });

  it.each(["student", "pro", "power"] as const)(
    "falls back to free when a %s pass has ended, keeping extras",
    (plan) => {
      const extras = {email: 5, site: 2, draft: 0, resume_scan: 1};
      const out = effectivePlan(
        {plan, periodEnd: at("2026-12-01T00:00:00Z"), extras},
        now,
      );
      expect(out).toEqual({plan: "free", periodEnd: null, extras});
    },
  );

  it("falls back to free for a Student or Pro pass with no end date", () => {
    expect(
      effectivePlan({plan: "pro", periodEnd: null, extras: NO_EXTRAS}, now)
        .plan,
    ).toBe("free");
    expect(
      effectivePlan({plan: "student", periodEnd: null, extras: NO_EXTRAS}, now)
        .plan,
    ).toBe("free");
  });

  it("keeps an active pass, and Power for good", () => {
    const student = {
      plan: "student" as const,
      periodEnd: at("2027-01-10T00:00:00Z"),
      extras: NO_EXTRAS,
    };
    expect(effectivePlan(student, now)).toBe(student);
    expect(effectivePlan(forGood, now)).toBe(forGood);
  });

  it("reads an old Lifetime row as Power", () => {
    expect(planFromDb("lifetime")).toBe("power");
    expect(planFromDb("student")).toBe("student");
  });
});

describe("billingPeriod", () => {
  it("gives Free credits once: the same period forever, with no refill", () => {
    const p = billingPeriod(free, now);
    expect(p).toMatchObject({window: "once", base: "once", resetsAt: null});
    expect(billingPeriod(free, at("2027-06-01T00:00:00Z")).base).toBe("once");
    expect(p.spec.limits).toEqual({
      email: 10,
      site: 10,
      draft: 3,
      resume_scan: 2,
    });
  });

  it("runs a pass until its end date and adds extras to the limits", () => {
    const end = at("2027-01-10T05:00:00Z");
    const p = billingPeriod(
      {
        plan: "pro",
        periodEnd: end,
        extras: {email: 10, site: 0, draft: 1, resume_scan: 2},
      },
      now,
    );
    expect(p).toMatchObject({
      window: "pass",
      base: `p:${end.toISOString()}`,
      resetsAt: end,
    });
    expect(p.spec.limits).toEqual({
      email: 70,
      site: 80,
      draft: 41,
      resume_scan: 12,
    });
  });

  it.each([
    ["student", {email: 30, site: 30, draft: 15, resume_scan: 5}],
    ["pro", {email: 60, site: 80, draft: 40, resume_scan: 10}],
    ["power", {email: 100, site: 150, draft: 80, resume_scan: 20}],
  ] as const)("gives %s its limits", (plan, limits) => {
    expect(
      billingPeriod(
        {plan, periodEnd: at("2027-01-10T05:00:00Z"), extras: NO_EXTRAS},
        now,
      ).spec.limits,
    ).toEqual(limits);
  });

  it("refills Power for good at the start of each IST month", () => {
    const lastMinute = billingPeriod(forGood, at("2026-12-31T18:29:00Z"));
    const firstMinute = billingPeriod(forGood, at("2026-12-31T18:31:00Z"));
    expect(lastMinute).toMatchObject({window: "month", base: "m:2026-12"});
    expect(firstMinute.base).toBe("m:2027-01");
    expect(lastMinute.resetsAt?.toISOString()).toBe("2026-12-31T18:30:00.000Z");
  });

  it("counts email per IST day on every plan", () => {
    const before = billingPeriod(free, at("2026-12-17T18:29:00Z"));
    const after = billingPeriod(free, at("2026-12-17T18:31:00Z"));
    expect(before.emailBase).toBe("d:2026-12-17");
    expect(after.emailBase).toBe("d:2026-12-18");
    expect(before.emailResetsAt.toISOString()).toBe("2026-12-17T18:30:00.000Z");
    const pass = billingPeriod(
      {plan: "pro", periodEnd: at("2027-01-10T05:00:00Z"), extras: NO_EXTRAS},
      at("2026-12-17T10:00:00Z"),
    );
    expect(periodCounterKey(pass, "email")).toBe("d:2026-12-17");
    expect(periodCounterKey(pass, "site")).toBe(
      "site:p:2027-01-10T05:00:00.000Z",
    );
  });
});

describe("counter keys", () => {
  it("keeps email keys bare and prefixes the others", () => {
    expect(counterKey("email", "d:2026-12-17")).toBe("d:2026-12-17");
    expect(counterKey("draft", "once")).toBe("draft:once");
    expect(counterKey("resume_scan", "once")).toBe("resume_scan:once");
    expect(counterKey("site", "m:2026-12")).toBe("site:m:2026-12");
  });

  it.each(["email", "site", "draft", "resume_scan"] as const)(
    "reads the meter back from a %s key",
    (m) => {
      expect(
        meterOfCounterKey(counterKey(m, "p:2027-01-10T05:00:00.000Z")),
      ).toBe(m);
    },
  );
});

describe("old counter keys", () => {
  it("still reads the meter of a key from before drafts and scans were split", () => {
    expect(meterOfCounterKey("ai:once")).toBe("ai");
    expect(meterOfCounterKey("ai:p:2027-01-10T05:00:00.000Z")).toBe("ai");
  });
});
