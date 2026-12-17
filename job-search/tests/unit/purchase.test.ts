import { describe, expect, it } from "vitest";
import { planAfterPurchase } from "@/server/modules/billing/purchase";

const now = new Date("2026-12-17T10:00:00Z");
const in30Days = new Date("2027-01-16T10:00:00Z");

describe("planAfterPurchase", () => {
  it("gives a new user a 30-day Pro pass", () => {
    expect(planAfterPurchase(null, "pro", now)).toEqual({ plan: "pro", periodEnd: in30Days });
    expect(planAfterPurchase({ plan: "free", periodEnd: null }, "pro", now)).toEqual({ plan: "pro", periodEnd: in30Days });
  });

  it("starts a fresh 30-day pass when Pro is bought again", () => {
    const active = { plan: "pro" as const, periodEnd: new Date("2026-12-27T00:00:00Z") };
    expect(planAfterPurchase(active, "pro", now)).toEqual({ plan: "pro", periodEnd: in30Days });
  });

  it("makes Lifetime permanent, and never downgrades it", () => {
    expect(planAfterPurchase({ plan: "pro", periodEnd: in30Days }, "lifetime", now)).toEqual({ plan: "lifetime", periodEnd: null });
    expect(planAfterPurchase({ plan: "lifetime", periodEnd: null }, "pro", now)).toEqual({ plan: "lifetime", periodEnd: null });
  });
});
