import { PLANS, type LedgerMeter, type Meter, type PlanId, type PlanSpec } from "@/lib/billing/plans";

// Pure billing-period math. No database, no clock: `now` is passed in, so it's unit tested.
// Free: credits given once, never refilled. Student/Pro/Power: one 30-day pass until periodEnd.
// Power with no periodEnd (old Lifetime buyers): credits refill each month.
// Email isn't a credit: it has a daily cap. All boundaries are at midnight India time (IST, UTC+5:30).

const IST_OFFSET_MS = 5.5 * 3600_000;
const DAY_MS = 86_400_000;

export const METERS: Meter[] = ["email", "site", "draft", "resume_scan"];

export type Extras = Record<Meter, number>;
export const NO_EXTRAS: Extras = { email: 0, site: 0, draft: 0, resume_scan: 0 };

export type Entitlement = { plan: PlanId; periodEnd: Date | null; extras: Extras };

export type CreditWindow = "once" | "pass" | "month";

export type BillingPeriod = {
  plan: PlanId;
  spec: PlanSpec; // limits include any extra credits given
  window: CreditWindow;
  base: string; // identifies the credit period; part of the credit counter keys
  resetsAt: Date | null; // null: Free credits never refill
  emailBase: string; // today (IST); the email counter key
  emailResetsAt: Date;
};

const istDayIndex = (d: Date) => Math.floor((d.getTime() + IST_OFFSET_MS) / DAY_MS);
const istMidnight = (dayIndex: number) => new Date(dayIndex * DAY_MS - IST_OFFSET_MS);
const istDate = (d: Date) => new Date(d.getTime() + IST_OFFSET_MS);

/** Power with no end date: an old Lifetime purchase, kept for good. */
export const isPermanent = (ent: Pick<Entitlement, "plan" | "periodEnd">) => ent.plan === "power" && !ent.periodEnd;

/** The plan in force now: a pass that has ended falls back to Free (extras are kept). */
export function effectivePlan(row: Entitlement | null, now: Date): Entitlement {
  if (!row) return { plan: "free", periodEnd: null, extras: NO_EXTRAS };
  if (row.plan === "free" || isPermanent(row)) return row;
  if (!row.periodEnd || row.periodEnd < now) return { plan: "free", periodEnd: null, extras: row.extras };
  return row;
}

export function billingPeriod(ent: Entitlement, now: Date): BillingPeriod {
  const base = PLANS[ent.plan];
  const spec: PlanSpec = {
    ...base,
    limits: Object.fromEntries(METERS.map((m) => [m, base.limits[m] + ent.extras[m]])) as Record<Meter, number>,
  };
  const today = istDayIndex(now);
  const email = { emailBase: `d:${new Date(today * DAY_MS).toISOString().slice(0, 10)}`, emailResetsAt: istMidnight(today + 1) };

  if (ent.plan !== "free" && ent.periodEnd) {
    return { plan: ent.plan, spec, window: "pass", base: `p:${ent.periodEnd.toISOString()}`, resetsAt: ent.periodEnd, ...email };
  }
  if (isPermanent(ent)) {
    const d = istDate(now);
    const nextMonth = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - IST_OFFSET_MS);
    return { plan: ent.plan, spec, window: "month", base: `m:${d.toISOString().slice(0, 7)}`, resetsAt: nextMonth, ...email };
  }
  // Free. (A pass with no end date never gets here: effectivePlan turns it into Free.)
  return { plan: ent.plan, spec, window: "once", base: "once", resetsAt: null, ...email };
}

/** Counter key for one meter in one period. Email keys stay bare, as before. */
export const counterKey = (meter: Meter, base: string) => (meter === "email" ? base : `${meter}:${base}`);

/** The counter key a meter uses in this period: email counts per day, the others per credit period. */
export const periodCounterKey = (p: BillingPeriod, meter: Meter) => counterKey(meter, meter === "email" ? p.emailBase : p.base);

/** The meter a counter key belongs to. Keys from before the split may still say "ai". */
export function meterOfCounterKey(key: string): LedgerMeter {
  const prefix = key.split(":")[0];
  return (["site", "draft", "resume_scan", "ai"] as const).find((m) => m === prefix) ?? "email";
}
