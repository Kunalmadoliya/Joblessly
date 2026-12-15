export type PlanId = "free" | "pro" | "lifetime";

export type PlanSpec = {
  id: PlanId;
  name: string;
  pricePaise: number;
  priceLabel: string;

  limit: number;
  window: "day" | "pass";
  blurb: string;
};

export const PLANS: Record<PlanId, PlanSpec> = {
  free: { id: "free", name: "Free", pricePaise: 0, priceLabel: "₹0", limit: 10, window: "day", blurb: "10 emails a day" },
  pro: { id: "pro", name: "Pro", pricePaise: 20_000, priceLabel: "₹200", limit: 100, window: "pass", blurb: "100 emails over 30 days" },
  lifetime: {
    id: "lifetime",
    name: "Lifetime",
    pricePaise: 150_000,
    priceLabel: "₹1,500 once",
    limit: 300,
    window: "day",
    blurb: "Unlimited, fair use up to 300 a day",
  },
};

export const PRO_PASS_DAYS = 30;
export const isPaidPlan = (p: string): p is "pro" | "lifetime" => p === "pro" || p === "lifetime";
