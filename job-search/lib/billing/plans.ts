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

/** `hint` says what uses one, in the user's words. */
export const METER_LABEL: Record<Meter, { one: string; many: string; title: string; hint: string }> = {
  email: { one: "email", many: "emails", title: "Emails today", hint: "Sent from your Gmail. Free, with a daily limit that keeps your account safe." },
  ai: { one: "AI action", many: "AI actions", title: "AI actions", hint: "One for each email AI drafts, resume it reads, or web search for contacts." },
  site: { one: "company search", many: "company searches", title: "Company searches", hint: "One for each company we look up for phone numbers and HR emails." },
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
    blurb: "10 company searches and 5 AI actions, one time",
  },
  student: {
    id: "student",
    name: "Student",
    pricePaise: 19_900,
    priceLabel: "₹199",
    limits: { email: 50, ai: 20, site: 30 },
    window: "pass",
    importRows: 30,
    blurb: "30 company searches and 20 AI actions for 30 days",
  },
  pro: {
    id: "pro",
    name: "Pro",
    pricePaise: 49_900,
    priceLabel: "₹499",
    limits: { email: 50, ai: 50, site: 80 },
    window: "pass",
    importRows: 80,
    blurb: "80 company searches and 50 AI actions for 30 days",
  },
  power: {
    id: "power",
    name: "Power",
    pricePaise: 99_900,
    priceLabel: "₹999",
    limits: { email: 50, ai: 100, site: 150 },
    window: "pass",
    importRows: 150,
    blurb: "150 company searches and 100 AI actions for 30 days",
  },
};

/**
 * What a plan gives, in the words the pricing pages use. Plans differ only in amounts;
 * everything in PLAN_INCLUDES comes with every plan, Free too.
 */
export function planPoints(p: PlanSpec): string[] {
  return [
    `${p.limits.site} company searches`,
    `${p.limits.ai} AI actions`,
    `${p.limits.email} emails a day`,
    `Import ${p.importRows} companies at once`,
  ];
}

/** Free in every plan: none of these use a credit. */
export const PLAN_INCLUDES = [
  "Company brief",
  "Call log and call-back reminders",
  "Job board",
  "Follow-up reminders",
  "Gmail inbox sorting",
];

export const PASS_DAYS = 30;
export const isPaidPlan = (p: string): p is PaidPlanId => (PAID_PLANS as readonly string[]).includes(p);

/**
 * The database still holds "lifetime" for users who bought it before these plans.
 * They keep Power for good, with credits refilling each month.
 */
export const planFromDb = (p: PlanId | "lifetime"): PlanId => (p === "lifetime" ? "power" : p);

/** One line that explains what the two credits buy. */
export const CREDIT_NOTE =
  "A search finds a company's phone numbers and HR emails. An AI action drafts an email, reads your resume or searches the web for contacts.";
