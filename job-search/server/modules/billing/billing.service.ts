import { HttpError } from "@/lib/api";
import { isAdminUser } from "@/lib/admins";
import { METER_LABEL, PLANS, type Meter, type PlanFeature, type PlanId } from "@/lib/billing/plans";
import {
  commitReservation,
  countSavedCompanies,
  findAbandonedReservations,
  findCounters,
  findEntitlement,
  legacyRefund,
  releaseReservation,
  reserveCredits,
} from "./billing.repository";
import { billingPeriod, effectivePlan, meterOfCounterKey, METERS, periodCounterKey, type CreditWindow } from "./periods";

// Credits: reserve before slow work, commit when it succeeds, refund when it fails.
// A "credit key" is the reservation id that reserve() returns. Keys from before
// reservations existed were bare period keys; refund() still accepts those.

/** resetsAt: when this meter refills; null for Free credits, which never do. */
export type MeterUsage = { used: number; limit: number; resetsAt: string | null; unlimited?: boolean };

// Admins have no cap on searches, drafts, resume scans or saved companies. Email keeps its daily cap: it protects their Gmail.
const ADMIN_LIMIT = 1_000_000;
const UNCAPPED_FOR_ADMINS: Meter[] = ["site", "draft", "resume_scan"];
const limitFor = (meter: Meter, planLimit: number, admin: boolean) => (admin && UNCAPPED_FOR_ADMINS.includes(meter) ? ADMIN_LIMIT : planLimit);
export type Usage = {
  plan: PlanId;
  /** once: Free, never refills. pass: ends at resetsAt. month: refills at resetsAt. */
  window: CreditWindow;
  /** When searches, drafts and resume scans refill (or the pass ends). */
  resetsAt: string | null;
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
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  const rows = await findCounters(userId, METERS.map((m) => periodCounterKey(p, m)));
  const resets: Record<Meter, Date | null> = { email: p.emailResetsAt, site: p.resetsAt, draft: p.resetsAt, resume_scan: p.resetsAt };
  const meters = Object.fromEntries(
    METERS.map((m) => [
      m,
      {
        used: rows.find((r) => r.periodKey === periodCounterKey(p, m))?.count ?? 0,
        limit: limitFor(m, p.spec.limits[m], admin),
        resetsAt: resets[m]?.toISOString() ?? null,
        ...(admin && UNCAPPED_FOR_ADMINS.includes(m) ? { unlimited: true } : {}),
      },
    ]),
  ) as Record<Meter, MeterUsage>;
  return {
    plan: p.plan,
    window: p.window,
    resetsAt: p.resetsAt?.toISOString() ?? null,
    importRows: p.spec.bulkImport,
    used: meters.email.used,
    limit: meters.email.limit,
    meters,
  };
}

/** Take credits if the plan allows. Returns a credit key, or null when the user is out of credits. */
export async function reserve(userId: string, meter: Meter, amount = 1): Promise<string | null> {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  // Still recorded for admins, so usage stats stay true; only the cap is lifted.
  return reserveCredits(userId, meter, periodCounterKey(p, meter), amount, limitFor(meter, p.spec.limits[meter], admin));
}

/** Like reserve(), but throws a 402 with a message that says what's left and when it resets. */
export async function spend(userId: string, meter: Meter, amount = 1): Promise<string> {
  const key = await reserve(userId, meter, amount);
  if (key) return key;
  const u = await usage(userId);
  const m = u.meters[meter];
  const left = Math.max(0, m.limit - m.used);
  throw new HttpError(402, outOfCreditsMessage(meter, left, m, u), "quota_exceeded");
}

/** Throws the same 402 as spend() when the user has none of this credit left, without taking one. */
export async function ensureCredits(userId: string, meter: Meter, amount = 1) {
  const u = await usage(userId);
  const m = u.meters[meter];
  const left = Math.max(0, m.limit - m.used);
  if (left < amount) throw new HttpError(402, outOfCreditsMessage(meter, left, m, u), "quota_exceeded");
}

function outOfCreditsMessage(meter: Meter, left: number, m: MeterUsage, u: Usage) {
  const label = METER_LABEL[meter];
  // Email isn't bought: the daily cap protects the user's Gmail, so the answer is to wait.
  if (meter === "email") {
    return left > 0
      ? `You can send ${left} more ${left === 1 ? label.one : label.many} today. Try fewer.`
      : `You've sent ${m.limit} emails today, the most we send in a day to keep your Gmail safe. Sending opens again at midnight.`;
  }
  if (left > 0) return `You have ${left} ${left === 1 ? label.one : label.many} left. Recharge to do more, or try fewer.`;
  const used = `You've used all ${m.limit} ${label.many} on the ${PLANS[u.plan].name} plan.`;
  if (!m.resetsAt) return `${used} Pick a plan to keep going.`;
  const when = new Date(m.resetsAt).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  return u.window === "pass" ? `${used} Recharge for more. Your pass ends ${when}.` : `${used} Recharge for more, or wait until ${when}.`;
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

// ---- Plan limits that aren't credits ----------------------------------------

/**
 * How many more companies the user can put on their list. null: no limit (Power, admins).
 * A company already on the list never counts against it.
 */
export async function savedCompaniesRoom(userId: string, companyId?: string): Promise<number | null> {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  const cap = p.spec.savedCompanies;
  if (cap === null || admin) return null;
  const { total, alreadySaved } = await countSavedCompanies(userId, companyId);
  return alreadySaved ? Math.max(1, cap - total) : Math.max(0, cap - total);
}

export const SAVED_COMPANIES_FULL = "saved_companies_full";

/** Throws a 402 if the user's list is full. Pass companyId when adding a known company. */
export async function assertRoomForCompany(userId: string, companyId?: string) {
  const room = await savedCompaniesRoom(userId, companyId);
  if (room !== null && room <= 0) {
    const p = await periodFor(userId);
    throw new HttpError(
      402,
      `You've saved ${p.spec.savedCompanies} companies, the most on the ${PLANS[p.plan].name} plan. Remove some from your board or pick a bigger plan.`,
      SAVED_COMPANIES_FULL,
    );
  }
}

/** Does the user's current plan include this feature? Admins get every feature. */
export async function hasFeature(userId: string, feature: PlanFeature) {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  return admin || p.spec.features[feature];
}

/** Autopilot jobs a month on the user's plan: 0 when not included, null for no cap (admins). */
export async function autopilotJobLimit(userId: string): Promise<number | null> {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  return admin ? null : p.spec.autopilotJobs;
}

/** Directory adds a month on the user's plan: 0 when not included, null for no cap (admins). */
export async function directoryAddLimit(userId: string): Promise<number | null> {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  return admin ? null : p.spec.directoryAddsPerMonth;
}

/** Throws a 402 when the user's plan doesn't include the feature. */
export async function requireFeature(userId: string, feature: PlanFeature, what: string) {
  if (await hasFeature(userId, feature)) return;
  const p = await periodFor(userId);
  throw new HttpError(402, `${what} isn't in the ${PLANS[p.plan].name} plan. Pick a bigger plan to use it.`, "feature_locked");
}

/** Refund reservations whose job never finished. Run by a cron. */
export async function releaseAbandonedReservations(now = new Date()) {
  const stale = await findAbandonedReservations(new Date(now.getTime() - ABANDONED_AFTER_MS));
  let released = 0;
  for (const r of stale) if (await releaseReservation(r.userId, r.id)) released++;
  return { released };
}
