import { createHmac, timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import Razorpay from "razorpay";
import { db } from "../db";
import { entitlements, payments } from "../db/schema";
import { env } from "../env";
import { PLANS, PRO_PASS_DAYS } from "./plans";

const g = globalThis as unknown as { __rzp?: Razorpay };
function rzp() {
  g.__rzp ??= new Razorpay({ key_id: env().RAZORPAY_KEY_ID, key_secret: env().RAZORPAY_KEY_SECRET });
  return g.__rzp;
}

function safeEqualHex(a: string, b: string) {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export async function createOrder(userId: string, planId: "pro" | "lifetime") {
  const plan = PLANS[planId];
  const order = await rzp().orders.create({
    amount: plan.pricePaise,
    currency: "INR",
    receipt: `jh_${Date.now().toString(36)}`,
    notes: { userId, plan: planId },
  });
  await db.insert(payments).values({
    userId,
    plan: planId,
    amountPaise: plan.pricePaise,
    razorpayOrderId: order.id,
  });
  return { orderId: order.id, amount: plan.pricePaise, currency: "INR", keyId: env().RAZORPAY_KEY_ID };
}

export function verifyCheckoutSignature(orderId: string, paymentId: string, signature: string) {
  const expected = createHmac("sha256", env().RAZORPAY_KEY_SECRET).update(`${orderId}|${paymentId}`).digest("hex");
  return safeEqualHex(expected, signature);
}

export function verifyWebhookSignature(rawBody: string, signature: string) {
  if (!env().RAZORPAY_WEBHOOK_SECRET) return false;
  const expected = createHmac("sha256", env().RAZORPAY_WEBHOOK_SECRET).update(rawBody).digest("hex");
  return safeEqualHex(expected, signature);
}

export async function fulfillOrder(orderId: string, paymentId: string): Promise<{ plan: string; already: boolean }> {
  const payment = await rzp().payments.fetch(paymentId);
  const row = await db.query.payments.findFirst({ where: eq(payments.razorpayOrderId, orderId) });
  if (!row) throw new Error("Unknown order.");
  if (payment.order_id !== orderId || Number(payment.amount) !== row.amountPaise || payment.currency !== "INR") {
    throw new Error("Payment does not match the order.");
  }
  if (payment.status === "authorized") await rzp().payments.capture(paymentId, row.amountPaise, "INR");
  else if (payment.status !== "captured") throw new Error(`Payment is ${payment.status}.`);

  return db.transaction(async (tx) => {
    const [locked] = await tx.execute<{ status: string }>(
      sql`select status from payments where razorpay_order_id = ${orderId} for update`,
    ).then((r) => r.rows);
    if (locked?.status === "paid") return { plan: row.plan, already: true };

    await tx
      .update(payments)
      .set({ status: "paid", razorpayPaymentId: paymentId, paidAt: new Date() })
      .where(eq(payments.razorpayOrderId, orderId));

    const existing = await tx.query.entitlements.findFirst({ where: eq(entitlements.userId, row.userId) });
    if (row.plan === "lifetime" || existing?.plan === "lifetime") {
      await tx
        .insert(entitlements)
        .values({ userId: row.userId, plan: "lifetime", periodEnd: null })
        .onConflictDoUpdate({ target: entitlements.userId, set: { plan: "lifetime", periodEnd: null } });
    } else {
      const periodEnd = new Date(Date.now() + PRO_PASS_DAYS * 86_400_000);
      await tx
        .insert(entitlements)
        .values({ userId: row.userId, plan: "pro", periodEnd })
        .onConflictDoUpdate({ target: entitlements.userId, set: { plan: "pro", periodEnd } });
    }
    return { plan: row.plan, already: false };
  });
}

export async function markFailed(orderId: string) {
  await db.update(payments).set({ status: "failed" }).where(sql`${payments.razorpayOrderId} = ${orderId} and ${payments.status} = 'created'`);
}
