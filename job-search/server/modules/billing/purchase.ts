import { PASS_DAYS, type PaidPlanId, type PlanId } from "@/lib/billing/plans";

// Pure rule for what a purchase does to a user's plan. `now` is passed in, so it's unit tested.

export type PlanState = { plan: PlanId | "lifetime"; periodEnd: Date | null };

/**
 * Buying a plan starts a fresh 30-day pass of that plan from now (the billing page says
 * so). Old Lifetime buyers have Power for good, and nothing replaces that. An order for
 * "lifetime" placed before the new plans, and paid late, still gives Power for good.
 */
export function planAfterPurchase(current: PlanState | null, bought: PaidPlanId | "lifetime", now: Date): PlanState {
  const permanent = current?.plan === "lifetime" || (current?.plan === "power" && !current.periodEnd);
  if (bought === "lifetime" || permanent) return { plan: "power", periodEnd: null };
  return { plan: bought, periodEnd: new Date(now.getTime() + PASS_DAYS * 86_400_000) };
}
