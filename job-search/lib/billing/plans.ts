export type PlanId = "free" | "pro" | "lifetime";
export type Meter = "email" | "ai" | "site";

export type PlanSpec = {
  id: PlanId;
  name: string;
  pricePaise: number;
  priceLabel: string;
  limits: Record<Meter, number>;
  window: "3days" | "pass" | "day";
  importRows: number;
  blurb: string;
};

export const METER_LABEL: Record<Meter, { one: string; many: string }> = {
  email: { one: "email", many: "emails" },
  ai: { one: "AI use", many: "AI uses" },
  site: { one: "company search", many: "company searches" },
};

export const PLANS: Record<PlanId, PlanSpec> = {
  free: {
    id: "free",
    name: "Free",
    pricePaise: 0,
    priceLabel: "₹0",
    limits: { email: 3, ai: 5, site: 10 },
    window: "3days",
    importRows: 10,
    blurb: "10 companies, 3 emails and 5 AI uses every 3 days",
  },
  pro: {
    id: "pro",
    name: "Pro",
    pricePaise: 20_000,
    priceLabel: "₹200",
    limits: { email: 100, ai: 150, site: 300 },
    window: "pass",
    importRows: 300,
    blurb: "300 companies, 100 emails and 150 AI uses for 30 days",
  },
  lifetime: {
    id: "lifetime",
    name: "Lifetime",
    pricePaise: 150_000,
    priceLabel: "₹1,500 once",
    limits: { email: 300, ai: 100, site: 100 },
    window: "day",
    importRows: 500,
    blurb: "Up to 100 companies, 300 emails and 100 AI uses a day, for good",
  },
};

export const FREE_WINDOW_DAYS = 3;
export const PRO_PASS_DAYS = 30;
export const isPaidPlan = (p: string): p is "pro" | "lifetime" => p === "pro" || p === "lifetime";
