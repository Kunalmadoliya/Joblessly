import { PRO_PASS_DAYS, type PlanId } from "@/lib/billing/plans";

// Pure rule for what a purchase does to a user's plan. `now` is passed in, so it's unit tested.

export type PlanState = { plan: PlanId; periodEnd: Date | null };

/**
 * Lifetime never goes back. Otherwise a Pro purchase starts a fresh 30-day pass from now
 * (the billing page says so: "Buying again starts a fresh 30-day pass").
 */
export function planAfterPurchase(current: PlanState | null, bought: "pro" | "lifetime", now: Date): PlanState {
  if (bought === "lifetime" || current?.plan === "lifetime") return { plan: "lifetime", periodEnd: null };
  return { plan: "pro", periodEnd: new Date(now.getTime() + PRO_PASS_DAYS * 86_400_000) };
}
