import { describe, expect, it } from "vitest";
import { planAfterPurchase } from "@/server/modules/billing/purchase";

const now = new Date("2026-12-17T10:00:00Z");
const in30Days = new Date("2027-01-16T10:00:00Z");

describe("planAfterPurchase", () => {
  it.each(["student", "pro", "power"] as const)("gives a new user a 30-day %s pass", (plan) => {
    expect(planAfterPurchase(null, plan, now)).toEqual({ plan, periodEnd: in30Days });
    expect(planAfterPurchase({ plan: "free", periodEnd: null }, plan, now)).toEqual({ plan, periodEnd: in30Days });
  });

  it("starts a fresh 30-day pass of the plan just bought, up or down", () => {
    const active = { plan: "student" as const, periodEnd: new Date("2026-12-27T00:00:00Z") };
    expect(planAfterPurchase(active, "student", now)).toEqual({ plan: "student", periodEnd: in30Days });
    expect(planAfterPurchase(active, "power", now)).toEqual({ plan: "power", periodEnd: in30Days });
    expect(planAfterPurchase({ plan: "power", periodEnd: active.periodEnd }, "pro", now)).toEqual({ plan: "pro", periodEnd: in30Days });
  });

  it("never takes away Power for good from an old Lifetime buyer", () => {
    expect(planAfterPurchase({ plan: "lifetime", periodEnd: null }, "pro", now)).toEqual({ plan: "power", periodEnd: null });
    expect(planAfterPurchase({ plan: "power", periodEnd: null }, "student", now)).toEqual({ plan: "power", periodEnd: null });
  });

  it("gives Power for good for an old Lifetime order paid late", () => {
    expect(planAfterPurchase({ plan: "pro", periodEnd: in30Days }, "lifetime", now)).toEqual({ plan: "power", periodEnd: null });
  });
});
