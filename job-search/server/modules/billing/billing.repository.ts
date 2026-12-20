import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { planFromDb, type LedgerMeter, type Meter } from "@/lib/billing/plans";
import { db } from "@/lib/db";
import { creditReservations, entitlements, pipelineEntries, usageCounters, usageEvents } from "@/lib/db/schema";
import type { Entitlement } from "./periods";

// Database access for plans and credits. Every query is scoped by userId,
// except the cleanup sweep, which works across users by design.

export async function findEntitlement(userId: string): Promise<Entitlement | null> {
  const row = await db.query.entitlements.findFirst({ where: eq(entitlements.userId, userId) });
  if (!row) return null;
  // An old Lifetime row reads as Power with no end date: Power for good.
  return { plan: planFromDb(row.plan), periodEnd: row.plan === "lifetime" ? null : row.periodEnd, extras: { email: row.extraEmail, site: row.extraSite, draft: row.extraDraft, resume_scan: row.extraScan } };
}

/** How many companies are on the user's list, and whether this one already is. */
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

/**
 * Take `amount` credits if that keeps the counter within `limit`, and record a reservation.
 * The counter update is one atomic statement, so concurrent calls can never pass the limit.
 * Returns the reservation id, or null when there aren't enough credits.
 */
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

/** Give a reservation's credits back. Only the first call for a reservation does anything. */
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

/** Mark a reservation as used, so the cleanup sweep leaves it alone. */
export async function commitReservation(userId: string, reservationId: string) {
  await db
    .update(creditReservations)
    .set({ status: "committed" })
    .where(and(eq(creditReservations.id, reservationId), eq(creditReservations.userId, userId), eq(creditReservations.status, "reserved")));
}

/** Refund for a credit key from before reservations existed (a bare period key). */
export async function legacyRefund(userId: string, periodKey: string, meter: LedgerMeter, amount: number) {
  await db
    .update(usageCounters)
    .set({ count: sql`greatest(${usageCounters.count} - ${amount}, 0)` })
    .where(and(eq(usageCounters.userId, userId), eq(usageCounters.periodKey, periodKey)));
  await db.insert(usageEvents).values({ userId, meter, amount: -amount });
}

/** Reservations still open after `olderThan`: their job was lost. */
export async function findAbandonedReservations(olderThan: Date, limit = 500) {
  return db
    .select({ id: creditReservations.id, userId: creditReservations.userId })
    .from(creditReservations)
    .where(and(eq(creditReservations.status, "reserved"), lt(creditReservations.createdAt, olderThan)))
    .limit(limit);
}
