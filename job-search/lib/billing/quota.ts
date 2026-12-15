import { eq, sql } from "drizzle-orm";
import { db } from "../db";
import { entitlements, usageCounters } from "../db/schema";
import { PLANS, type PlanId } from "./plans";

function istDay(d = new Date()) {
  return new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
}
function nextIstMidnight() {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  ist.setUTCHours(24, 0, 0, 0);
  return new Date(ist.getTime() - 5.5 * 3600_000);
}

export async function currentPlan(userId: string): Promise<{ plan: PlanId; periodEnd: Date | null }> {
  const row = await db.query.entitlements.findFirst({ where: eq(entitlements.userId, userId) });
  if (!row) return { plan: "free", periodEnd: null };
  if (row.plan === "pro" && (!row.periodEnd || row.periodEnd < new Date())) return { plan: "free", periodEnd: null };
  return { plan: row.plan, periodEnd: row.periodEnd };
}

async function window(userId: string) {
  const { plan, periodEnd } = await currentPlan(userId);
  const spec = PLANS[plan];
  const periodKey = spec.window === "day" ? `d:${istDay()}` : `p:${periodEnd!.toISOString()}`;
  const resetsAt = spec.window === "day" ? nextIstMidnight() : periodEnd!;
  return { plan, limit: spec.limit, periodKey, resetsAt };
}

export async function usage(userId: string) {
  const w = await window(userId);
  const row = await db.query.usageCounters.findFirst({
    where: (t, { and, eq }) => and(eq(t.userId, userId), eq(t.periodKey, w.periodKey)),
  });
  return { plan: w.plan, used: row?.count ?? 0, limit: w.limit, resetsAt: w.resetsAt.toISOString() };
}

export async function reserveSend(userId: string): Promise<string | null> {
  const w = await window(userId);
  const rows = await db
    .insert(usageCounters)
    .values({ userId, periodKey: w.periodKey, count: 1 })
    .onConflictDoUpdate({
      target: [usageCounters.userId, usageCounters.periodKey],
      set: { count: sql`${usageCounters.count} + 1`, updatedAt: new Date() },
      setWhere: sql`${usageCounters.count} < ${w.limit}`,
    })
    .returning({ count: usageCounters.count });
  return rows.length ? w.periodKey : null;
}

export async function refundSend(userId: string, periodKey: string) {
  await db
    .update(usageCounters)
    .set({ count: sql`greatest(${usageCounters.count} - 1, 0)` })
    .where(sql`${usageCounters.userId} = ${userId} and ${usageCounters.periodKey} = ${periodKey}`);
}
