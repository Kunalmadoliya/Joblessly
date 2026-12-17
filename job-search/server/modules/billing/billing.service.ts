import { HttpError } from "@/lib/api";
import { METER_LABEL, PLANS, type Meter, type PlanId } from "@/lib/billing/plans";
import {
  commitReservation,
  findAbandonedReservations,
  findCounters,
  findEntitlement,
  legacyRefund,
  releaseReservation,
  reserveCredits,
} from "./billing.repository";
import { billingPeriod, counterKey, effectivePlan, meterOfCounterKey, METERS } from "./periods";

// Credits: reserve before slow work, commit when it succeeds, refund when it fails.
// A "credit key" is the reservation id that reserve() returns. Keys from before
// reservations existed were bare period keys; refund() still accepts those.

export type MeterUsage = { used: number; limit: number };
export type Usage = {
  plan: PlanId;
  resetsAt: string;
  importRows: number;
  used: number;
  limit: number;
  meters: Record<Meter, MeterUsage>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Reservations still open after this long belong to a lost job and are refunded.
export const ABANDONED_AFTER_MS = 6 * 3600_000;

export async function currentPlan(userId: string, now = new Date()) {
  return effectivePlan(await findEntitlement(userId), now);
}

async function periodFor(userId: string, now = new Date()) {
  return billingPeriod(await currentPlan(userId, now), now);
}

export async function usage(userId: string): Promise<Usage> {
  const p = await periodFor(userId);
  const rows = await findCounters(userId, METERS.map((m) => counterKey(m, p.base)));
  const meters = Object.fromEntries(
    METERS.map((m) => [m, { used: rows.find((r) => r.periodKey === counterKey(m, p.base))?.count ?? 0, limit: p.spec.limits[m] }]),
  ) as Record<Meter, MeterUsage>;
  return { plan: p.plan, resetsAt: p.resetsAt.toISOString(), importRows: p.spec.importRows, used: meters.email.used, limit: meters.email.limit, meters };
}

/** Take credits if the plan allows. Returns a credit key, or null when the user is out of credits. */
export async function reserve(userId: string, meter: Meter, amount = 1): Promise<string | null> {
  const p = await periodFor(userId);
  return reserveCredits(userId, meter, counterKey(meter, p.base), amount, p.spec.limits[meter]);
}

/** Like reserve(), but throws a 402 with a message that says what's left and when it resets. */
export async function spend(userId: string, meter: Meter, amount = 1): Promise<string> {
  const key = await reserve(userId, meter, amount);
  if (key) return key;
  const u = await usage(userId);
  const m = u.meters[meter];
  const left = Math.max(0, m.limit - m.used);
  const when = new Date(u.resetsAt).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  const label = METER_LABEL[meter];
  const msg =
    left > 0
      ? `You have ${left} ${left === 1 ? label.one : label.many} left. Recharge to do more, or try fewer.`
      : `You've used all ${m.limit} ${label.many} on the ${PLANS[u.plan].name} plan. Recharge for more, or wait until ${when}.`;
  throw new HttpError(402, msg, "quota_exceeded");
}

/** Give credits back. Safe to call more than once for the same key: only the first call refunds. */
export async function refund(userId: string, creditKey: string, amount = 1) {
  if (UUID.test(creditKey)) {
    await releaseReservation(userId, creditKey);
    return;
  }
  await legacyRefund(userId, creditKey, meterOfCounterKey(creditKey), amount);
}

/** The work the credits paid for succeeded. Old-style keys have nothing to commit. */
export async function commit(userId: string, creditKey: string | null | undefined) {
  if (creditKey && UUID.test(creditKey)) await commitReservation(userId, creditKey);
}

/** Refund reservations whose job never finished. Run by a cron. */
export async function releaseAbandonedReservations(now = new Date()) {
  const stale = await findAbandonedReservations(new Date(now.getTime() - ABANDONED_AFTER_MS));
  let released = 0;
  for (const r of stale) if (await releaseReservation(r.userId, r.id)) released++;
  return { released };
}
