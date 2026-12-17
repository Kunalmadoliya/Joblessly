export type PlanId = "free" | "student" | "pro" | "power";
export type PaidPlanId = Exclude<PlanId, "free">;
export type Meter = "email" | "ai" | "site";

export const PAID_PLANS: readonly PaidPlanId[] = ["student", "pro", "power"];

export type PlanSpec = {
  id: PlanId;
  name: string;
  pricePaise: number;
  priceLabel: string;
  /** `site` and `ai` are credits for the whole period; `email` is a cap per day (IST), not paid for. */
  limits: Record<Meter, number>;
  /** once: Free credits are given one time and never refill. pass: a 30-day pass. */
  window: "once" | "pass";
  importRows: number;
  blurb: string;
};

export const METER_LABEL: Record<Meter, { one: string; many: string }> = {
  email: { one: "email", many: "emails" },
  ai: { one: "AI use", many: "AI uses" },
  site: { one: "company search", many: "company searches" },
};

// Each company search crawls up to 10 pages. Email costs us nothing, so it isn't a
// credit: the daily cap only keeps the user's Gmail account safe.
export const PLANS: Record<PlanId, PlanSpec> = {
  free: {
    id: "free",
    name: "Free",
    pricePaise: 0,
    priceLabel: "₹0",
    limits: { email: 20, ai: 5, site: 10 },
    window: "once",
    importRows: 10,
    blurb: "10 company searches and 5 AI uses, one time",
  },
  student: {
    id: "student",
    name: "Student",
    pricePaise: 19_900,
    priceLabel: "₹199",
    limits: { email: 50, ai: 20, site: 30 },
    window: "pass",
    importRows: 30,
    blurb: "30 company searches and 20 AI uses for 30 days",
  },
  pro: {
    id: "pro",
    name: "Pro",
    pricePaise: 49_900,
    priceLabel: "₹499",
    limits: { email: 50, ai: 50, site: 80 },
    window: "pass",
    importRows: 80,
    blurb: "80 company searches and 50 AI uses for 30 days",
  },
  power: {
    id: "power",
    name: "Power",
    pricePaise: 99_900,
    priceLabel: "₹999",
    limits: { email: 50, ai: 100, site: 150 },
    window: "pass",
    importRows: 150,
    blurb: "150 company searches and 100 AI uses for 30 days",
  },
};

export const PASS_DAYS = 30;
export const isPaidPlan = (p: string): p is PaidPlanId => (PAID_PLANS as readonly string[]).includes(p);

/**
 * The database still holds "lifetime" for users who bought it before these plans.
 * They keep Power for good, with credits refilling each month.
 */
export const planFromDb = (p: PlanId | "lifetime"): PlanId => (p === "lifetime" ? "power" : p);
