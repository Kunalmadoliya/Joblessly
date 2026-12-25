import { PASS_DAYS, type PaidPlanId, type PlanId } from "@/lib/billing/plans";

export type PlanState = { plan: PlanId | "lifetime"; periodEnd: Date | null };

export function planAfterPurchase(current: PlanState | null, bought: PaidPlanId | "lifetime", now: Date): PlanState {
  const permanent = current?.plan === "lifetime" || (current?.plan === "power" && !current.periodEnd);
  if (bought === "lifetime" || permanent) return { plan: "power", periodEnd: null };
  return { plan: bought, periodEnd: new Date(now.getTime() + PASS_DAYS * 86_400_000) };
}
