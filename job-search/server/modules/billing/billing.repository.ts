import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { planFromDb, type LedgerMeter, type Meter } from "@/lib/billing/plans";
import { db } from "@/lib/db";
import { creditReservations, entitlements, pipelineEntries, usageCounters, usageEvents } from "@/lib/db/schema";
import type { Entitlement } from "./periods";

export async function findEntitlement(userId: string): Promise<Entitlement | null> {
  const row = await db.query.entitlements.findFirst({ where: eq(entitlements.userId, userId) });
  if (!row) return null;
  return { plan: planFromDb(row.plan), periodEnd: row.plan === "lifetime" ? null : row.periodEnd, extras: { email: row.extraEmail, site: row.extraSite, draft: row.extraDraft, resume_scan: row.extraScan } };
}

export async function countSavedCompanies(userId: string, companyId?: string) {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      has: companyId ? sql<boolean>`bool_or(${pipelineEntries.companyId} = ${companyId})` : sql<boolean>`false`,
    })
    .from(pipelineEntries)
    .where(eq(pipelineEntries.userId, userId));
  return { total: row?.total ?? 0, alreadySaved: row?.has === true };
}

export async function findCounters(userId: string, keys: string[]) {
  return db.query.usageCounters.findMany({ where: and(eq(usageCounters.userId, userId), inArray(usageCounters.periodKey, keys)) });
}

export async function reserveCredits(userId: string, meter: Meter, periodKey: string, amount: number, limit: number) {
  if (amount > limit) return null;
  return db.transaction(async (tx) => {
    const counted = await tx
      .insert(usageCounters)
      .values({ userId, periodKey, count: amount })
      .onConflictDoUpdate({
        target: [usageCounters.userId, usageCounters.periodKey],
        set: { count: sql`${usageCounters.count} + ${amount}`, updatedAt: new Date() },
        setWhere: sql`${usageCounters.count} + ${amount} <= ${limit}`,
      })
      .returning({ count: usageCounters.count });
    if (!counted.length) return null;
    const [row] = await tx.insert(creditReservations).values({ userId, meter, periodKey, amount }).returning({ id: creditReservations.id });
    await tx.insert(usageEvents).values({ userId, meter, amount });
    return row.id;
  });
}

export async function releaseReservation(userId: string, reservationId: string) {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .update(creditReservations)
      .set({ status: "released" })
      .where(and(eq(creditReservations.id, reservationId), eq(creditReservations.userId, userId), eq(creditReservations.status, "reserved")))
      .returning();
    if (!row) return false;
    await tx
      .update(usageCounters)
      .set({ count: sql`greatest(${usageCounters.count} - ${row.amount}, 0)`, updatedAt: new Date() })
      .where(and(eq(usageCounters.userId, userId), eq(usageCounters.periodKey, row.periodKey)));
    await tx.insert(usageEvents).values({ userId, meter: row.meter, amount: -row.amount });
    return true;
  });
}

export async function commitReservation(userId: string, reservationId: string) {
  await db
    .update(creditReservations)
    .set({ status: "committed" })
    .where(and(eq(creditReservations.id, reservationId), eq(creditReservations.userId, userId), eq(creditReservations.status, "reserved")));
}

export async function legacyRefund(userId: string, periodKey: string, meter: LedgerMeter, amount: number) {
  await db
    .update(usageCounters)
    .set({ count: sql`greatest(${usageCounters.count} - ${amount}, 0)` })
    .where(and(eq(usageCounters.userId, userId), eq(usageCounters.periodKey, periodKey)));
  await db.insert(usageEvents).values({ userId, meter, amount: -amount });
}

export async function findAbandonedReservations(olderThan: Date, limit = 500) {
  return db
    .select({ id: creditReservations.id, userId: creditReservations.userId })
    .from(creditReservations)
    .where(and(eq(creditReservations.status, "reserved"), lt(creditReservations.createdAt, olderThan)))
    .limit(limit);
}
