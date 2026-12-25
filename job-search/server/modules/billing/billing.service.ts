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

export type MeterUsage = { used: number; limit: number; resetsAt: string | null; unlimited?: boolean };

const ADMIN_LIMIT = 1_000_000;
const UNCAPPED_FOR_ADMINS: Meter[] = ["site", "draft", "resume_scan"];
const limitFor = (meter: Meter, planLimit: number, admin: boolean) => (admin && UNCAPPED_FOR_ADMINS.includes(meter) ? ADMIN_LIMIT : planLimit);
export type Usage = {
  plan: PlanId;
  window: CreditWindow;
  resetsAt: string | null;
  importRows: number;
  used: number;
  limit: number;
  meters: Record<Meter, MeterUsage>;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

export async function reserve(userId: string, meter: Meter, amount = 1): Promise<string | null> {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  return reserveCredits(userId, meter, periodCounterKey(p, meter), amount, limitFor(meter, p.spec.limits[meter], admin));
}

export async function spend(userId: string, meter: Meter, amount = 1): Promise<string> {
  const key = await reserve(userId, meter, amount);
  if (key) return key;
  const u = await usage(userId);
  const m = u.meters[meter];
  const left = Math.max(0, m.limit - m.used);
  throw new HttpError(402, outOfCreditsMessage(meter, left, m, u), "quota_exceeded");
}

export async function ensureCredits(userId: string, meter: Meter, amount = 1) {
  const u = await usage(userId);
  const m = u.meters[meter];
  const left = Math.max(0, m.limit - m.used);
  if (left < amount) throw new HttpError(402, outOfCreditsMessage(meter, left, m, u), "quota_exceeded");
}

function outOfCreditsMessage(meter: Meter, left: number, m: MeterUsage, u: Usage) {
  const label = METER_LABEL[meter];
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

export async function refund(userId: string, creditKey: string, amount = 1) {
  if (UUID.test(creditKey)) {
    await releaseReservation(userId, creditKey);
    return;
  }
  await legacyRefund(userId, creditKey, meterOfCounterKey(creditKey), amount);
}

export async function commit(userId: string, creditKey: string | null | undefined) {
  if (creditKey && UUID.test(creditKey)) await commitReservation(userId, creditKey);
}

export async function savedCompaniesRoom(userId: string, companyId?: string): Promise<number | null> {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  const cap = p.spec.savedCompanies;
  if (cap === null || admin) return null;
  const { total, alreadySaved } = await countSavedCompanies(userId, companyId);
  return alreadySaved ? Math.max(1, cap - total) : Math.max(0, cap - total);
}

export const SAVED_COMPANIES_FULL = "saved_companies_full";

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

export async function hasFeature(userId: string, feature: PlanFeature) {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  return admin || p.spec.features[feature];
}

export async function autopilotJobLimit(userId: string): Promise<number | null> {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  return admin ? null : p.spec.autopilotJobs;
}

export async function directoryAddLimit(userId: string): Promise<number | null> {
  const [p, admin] = await Promise.all([periodFor(userId), isAdminUser(userId)]);
  return admin ? null : p.spec.directoryAddsPerMonth;
}

export async function requireFeature(userId: string, feature: PlanFeature, what: string) {
  if (await hasFeature(userId, feature)) return;
  const p = await periodFor(userId);
  throw new HttpError(402, `${what} isn't in the ${PLANS[p.plan].name} plan. Pick a bigger plan to use it.`, "feature_locked");
}

export async function releaseAbandonedReservations(now = new Date()) {
  const stale = await findAbandonedReservations(new Date(now.getTime() - ABANDONED_AFTER_MS));
  let released = 0;
  for (const r of stale) if (await releaseReservation(r.userId, r.id)) released++;
  return { released };
}
