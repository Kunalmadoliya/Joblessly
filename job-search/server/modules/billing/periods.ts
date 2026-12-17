import { FREE_WINDOW_DAYS, PLANS, type Meter, type PlanId, type PlanSpec } from "@/lib/billing/plans";

// Pure billing-period math. No database, no clock: `now` is passed in, so it's unit tested.
// Free: credits reset every 3 days. Pro: one pass until periodEnd. Lifetime: credits reset daily.
// All boundaries are at midnight India time (IST, UTC+5:30).

const IST_OFFSET_MS = 5.5 * 3600_000;
const DAY_MS = 86_400_000;

export const METERS: Meter[] = ["email", "ai", "site"];

export type Extras = Record<Meter, number>;
export const NO_EXTRAS: Extras = { email: 0, ai: 0, site: 0 };

export type Entitlement = { plan: PlanId; periodEnd: Date | null; extras: Extras };

export type BillingPeriod = {
  plan: PlanId;
  spec: PlanSpec; // limits include any extra credits bought
  base: string; // identifies the period; part of every counter key
  resetsAt: Date;
};

const istDayIndex = (d: Date) => Math.floor((d.getTime() + IST_OFFSET_MS) / DAY_MS);
const istMidnight = (dayIndex: number) => new Date(dayIndex * DAY_MS - IST_OFFSET_MS);

/** The plan in force now: an expired Pro pass falls back to Free (extras are kept). */
export function effectivePlan(row: Entitlement | null, now: Date): Entitlement {
  if (!row) return { plan: "free", periodEnd: null, extras: NO_EXTRAS };
  if (row.plan === "pro" && (!row.periodEnd || row.periodEnd < now)) return { plan: "free", periodEnd: null, extras: row.extras };
  return row;
}

export function billingPeriod(ent: Entitlement, now: Date): BillingPeriod {
  const base = PLANS[ent.plan];
  const spec: PlanSpec = {
    ...base,
    limits: {
      email: base.limits.email + ent.extras.email,
      ai: base.limits.ai + ent.extras.ai,
      site: base.limits.site + ent.extras.site,
    },
  };
  const today = istDayIndex(now);
  if (spec.window === "pass" && ent.periodEnd) {
    return { plan: ent.plan, spec, base: `p:${ent.periodEnd.toISOString()}`, resetsAt: ent.periodEnd };
  }
  if (spec.window === "day") {
    return { plan: ent.plan, spec, base: `d:${new Date(today * DAY_MS).toISOString().slice(0, 10)}`, resetsAt: istMidnight(today + 1) };
  }
  const block = Math.floor(today / FREE_WINDOW_DAYS);
  return { plan: ent.plan, spec, base: `f3:${block}`, resetsAt: istMidnight((block + 1) * FREE_WINDOW_DAYS) };
}

/** Counter key for one meter in one period. Email keeps the bare base for compatibility with existing rows. */
export const counterKey = (meter: Meter, base: string) => (meter === "email" ? base : `${meter}:${base}`);

export const meterOfCounterKey = (key: string): Meter => (key.startsWith("ai:") ? "ai" : key.startsWith("site:") ? "site" : "email");
