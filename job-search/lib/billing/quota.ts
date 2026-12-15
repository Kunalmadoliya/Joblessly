import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { entitlements, usageCounters, usageEvents } from "../db/schema";
import { FREE_WINDOW_DAYS, PLANS, type Meter, type PlanId } from "./plans";

const IST = 5.5 * 3600_000;
const DAY = 86_400_000;
const METERS: Meter[] = ["email", "ai", "site"];

function istDayIndex(d = new Date()) {
  return Math.floor((d.getTime() + IST) / DAY);
}
function istMidnight(dayIndex: number) {
  return new Date(dayIndex * DAY - IST);
}

type Extras = Record<Meter, number>;
const NO_EXTRAS: Extras = { email: 0, ai: 0, site: 0 };

export async function currentPlan(userId: string): Promise<{ plan: PlanId; periodEnd: Date | null; extras: Extras }> {
  const row = await db.query.entitlements.findFirst({ where: eq(entitlements.userId, userId) });
  if (!row) return { plan: "free", periodEnd: null, extras: NO_EXTRAS };
  const extras = { email: row.extraEmail, ai: row.extraAi, site: row.extraSite };
  if (row.plan === "pro" && (!row.periodEnd || row.periodEnd < new Date())) return { plan: "free", periodEnd: null, extras };
  return { plan: row.plan, periodEnd: row.periodEnd, extras };
}

async function period(userId: string) {
  const { plan, periodEnd, extras } = await currentPlan(userId);
  const base = PLANS[plan];
  const spec = { ...base, limits: { email: base.limits.email + extras.email, ai: base.limits.ai + extras.ai, site: base.limits.site + extras.site } };
  const today = istDayIndex();
  if (spec.window === "pass") return { plan, spec, base: `p:${periodEnd!.toISOString()}`, resetsAt: periodEnd! };
  if (spec.window === "day") return { plan, spec, base: `d:${new Date(today * DAY).toISOString().slice(0, 10)}`, resetsAt: istMidnight(today + 1) };
  const block = Math.floor(today / FREE_WINDOW_DAYS);
  return { plan, spec, base: `f3:${block}`, resetsAt: istMidnight((block + 1) * FREE_WINDOW_DAYS) };
}

const keyFor = (meter: Meter, base: string) => (meter === "email" ? base : `${meter}:${base}`);

export type MeterUsage = { used: number; limit: number };
export type Usage = { plan: PlanId; resetsAt: string; importRows: number; used: number; limit: number; meters: Record<Meter, MeterUsage> };

export async function usage(userId: string): Promise<Usage> {
  const p = await period(userId);
  const rows = await db.query.usageCounters.findMany({
    where: (t, { and, eq, inArray }) => and(eq(t.userId, userId), inArray(t.periodKey, METERS.map((m) => keyFor(m, p.base)))),
  });
  const meters = Object.fromEntries(
    METERS.map((m) => [m, { used: rows.find((r) => r.periodKey === keyFor(m, p.base))?.count ?? 0, limit: p.spec.limits[m] }]),
  ) as Record<Meter, MeterUsage>;
  return { plan: p.plan, resetsAt: p.resetsAt.toISOString(), importRows: p.spec.importRows, used: meters.email.used, limit: meters.email.limit, meters };
}

export async function reserve(userId: string, meter: Meter, amount = 1): Promise<string | null> {
  const p = await period(userId);
  const limit = p.spec.limits[meter];
  if (amount > limit) return null;
  const periodKey = keyFor(meter, p.base);
  const rows = await db
    .insert(usageCounters)
    .values({ userId, periodKey, count: amount })
    .onConflictDoUpdate({
      target: [usageCounters.userId, usageCounters.periodKey],
      set: { count: sql`${usageCounters.count} + ${amount}`, updatedAt: new Date() },
      setWhere: sql`${usageCounters.count} + ${amount} <= ${limit}`,
    })
    .returning({ count: usageCounters.count });
  if (!rows.length) return null;
  await db.insert(usageEvents).values({ userId, meter, amount }).catch(() => undefined);
  return periodKey;
}

export async function refund(userId: string, periodKey: string, amount = 1) {
  await db
    .update(usageCounters)
    .set({ count: sql`greatest(${usageCounters.count} - ${amount}, 0)` })
    .where(sql`${usageCounters.userId} = ${userId} and ${usageCounters.periodKey} = ${periodKey}`);
  const meter: Meter = periodKey.startsWith("ai:") ? "ai" : periodKey.startsWith("site:") ? "site" : "email";
  await db.insert(usageEvents).values({ userId, meter, amount: -amount }).catch(() => undefined);
}

export const reserveSend = (userId: string) => reserve(userId, "email");
export const refundSend = (userId: string, periodKey: string) => refund(userId, periodKey);
