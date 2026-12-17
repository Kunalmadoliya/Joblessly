import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import type { PaidPlanId } from "@/lib/billing/plans";
import { entitlements, payments } from "@/lib/db/schema";
import { planAfterPurchase } from "./purchase";

export type PaymentRow = typeof payments.$inferSelect;

export async function insertPayment(userId: string, plan: PaidPlanId, amountPaise: number, orderId: string) {
  await db.insert(payments).values({ userId, plan, amountPaise, razorpayOrderId: orderId });
}

export async function findOrderForUser(userId: string, orderId: string): Promise<PaymentRow | null> {
  const row = await db.query.payments.findFirst({ where: and(eq(payments.razorpayOrderId, orderId), eq(payments.userId, userId)) });
  return row ?? null;
}

export async function findOrder(orderId: string): Promise<PaymentRow | null> {
  const row = await db.query.payments.findFirst({ where: eq(payments.razorpayOrderId, orderId) });
  return row ?? null;
}

/**
 * Mark the order paid and give the user its plan, exactly once. The order row and the
 * user's entitlement row are both locked, so the checkout callback and the webhook
 * (or two orders at once) can't apply a plan twice or overwrite each other.
 */
export async function applyPaidOrder(orderId: string, paymentId: string, now: Date) {
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(payments).where(eq(payments.razorpayOrderId, orderId)).for("update");
    if (!order) return null;
    if (order.status === "paid") return { plan: order.plan, already: true };

    await tx.update(payments).set({ status: "paid", razorpayPaymentId: paymentId, paidAt: now }).where(eq(payments.id, order.id));

    await tx.insert(entitlements).values({ userId: order.userId }).onConflictDoNothing();
    const [current] = await tx.select().from(entitlements).where(eq(entitlements.userId, order.userId)).for("update");
    const next = planAfterPurchase(current, order.plan as PaidPlanId | "lifetime", now);
    await tx.update(entitlements).set(next).where(eq(entitlements.userId, order.userId));
    return { plan: order.plan, already: false };
  });
}

/** A payment attempt failed. Only an unpaid order changes; the user can still pay it on a retry. */
export async function markOrderFailed(orderId: string) {
  await db
    .update(payments)
    .set({ status: "failed" })
    .where(and(eq(payments.razorpayOrderId, orderId), sql`${payments.status} = 'created'`));
}
