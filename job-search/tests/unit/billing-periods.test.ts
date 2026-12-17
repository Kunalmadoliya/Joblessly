import { describe, expect, it } from "vitest";
import { billingPeriod, counterKey, effectivePlan, meterOfCounterKey, NO_EXTRAS } from "@/server/modules/billing/periods";

const at = (iso: string) => new Date(iso);
const free = { plan: "free" as const, periodEnd: null, extras: NO_EXTRAS };
const lifetime = { plan: "lifetime" as const, periodEnd: null, extras: NO_EXTRAS };

describe("effectivePlan", () => {
  it("treats a user with no entitlement as free", () => {
    expect(effectivePlan(null, at("2026-12-17T10:00:00Z")).plan).toBe("free");
  });

  it("falls back to free when a pro pass has ended, keeping bought extras", () => {
    const extras = { email: 5, ai: 0, site: 2 };
    const out = effectivePlan({ plan: "pro", periodEnd: at("2026-12-01T00:00:00Z"), extras }, at("2026-12-17T10:00:00Z"));
    expect(out).toEqual({ plan: "free", periodEnd: null, extras });
  });

  it("keeps an active pro pass and lifetime", () => {
    const pro = { plan: "pro" as const, periodEnd: at("2027-01-10T00:00:00Z"), extras: NO_EXTRAS };
    expect(effectivePlan(pro, at("2026-12-17T10:00:00Z"))).toBe(pro);
    expect(effectivePlan(lifetime, at("2026-12-17T10:00:00Z"))).toBe(lifetime);
  });
});

describe("billingPeriod", () => {
  it("resets free credits at an IST midnight within 3 days", () => {
    const now = at("2026-12-17T10:00:00Z");
    const p = billingPeriod(free, now);
    expect(p.base).toMatch(/^f3:\d+$/);
    expect(p.resetsAt.getTime()).toBeGreaterThan(now.getTime());
    expect(p.resetsAt.getTime() - now.getTime()).toBeLessThanOrEqual(3 * 86_400_000);
    // IST midnight is 18:30 UTC the day before.
    expect(p.resetsAt.toISOString()).toMatch(/T18:30:00\.000Z$/);
  });

  it("keeps the same free period until it resets, then starts a new one", () => {
    const p = billingPeriod(free, at("2026-12-17T10:00:00Z"));
    const justBefore = new Date(p.resetsAt.getTime() - 1000);
    const justAfter = new Date(p.resetsAt.getTime() + 1000);
    expect(billingPeriod(free, justBefore).base).toBe(p.base);
    expect(billingPeriod(free, justAfter).base).not.toBe(p.base);
  });

  it("gives lifetime a new period at each IST midnight, not UTC midnight", () => {
    const beforeIstMidnight = billingPeriod(lifetime, at("2026-12-17T18:29:00Z"));
    const afterIstMidnight = billingPeriod(lifetime, at("2026-12-17T18:31:00Z"));
    expect(beforeIstMidnight.base).toBe("d:2026-12-17");
    expect(afterIstMidnight.base).toBe("d:2026-12-18");
    expect(beforeIstMidnight.resetsAt.toISOString()).toBe("2026-12-17T18:30:00.000Z");
  });

  it("runs a pro pass until its end date and adds extras to the limits", () => {
    const end = at("2027-01-10T05:00:00Z");
    const p = billingPeriod({ plan: "pro", periodEnd: end, extras: { email: 10, ai: 1, site: 0 } }, at("2026-12-17T10:00:00Z"));
    expect(p.base).toBe(`p:${end.toISOString()}`);
    expect(p.resetsAt).toEqual(end);
    expect(p.spec.limits).toEqual({ email: 110, ai: 151, site: 300 });
  });
});

describe("counter keys", () => {
  it("keeps email keys bare and prefixes the others", () => {
    expect(counterKey("email", "f3:1")).toBe("f3:1");
    expect(counterKey("ai", "f3:1")).toBe("ai:f3:1");
    expect(counterKey("site", "d:2026-12-17")).toBe("site:d:2026-12-17");
  });

  it.each(["email", "ai", "site"] as const)("reads the meter back from a %s key", (m) => {
    expect(meterOfCounterKey(counterKey(m, "p:2027-01-10T05:00:00.000Z"))).toBe(m);
  });
});
