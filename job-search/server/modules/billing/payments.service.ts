import "server-only";
import { NonRetriableError } from "inngest";
import { HttpError } from "@/lib/api";
import { PLANS, type PaidPlanId } from "@/lib/billing/plans";
import { rateLimit } from "@/server/cache/rate-limit";
import { inngest } from "@/server/inngest/client";
import { paymentEventData, paymentEventReceived, type PaymentEvent } from "@/server/inngest/events";
import * as razorpay from "@/server/integrations/razorpay";
import { currentPlan } from "./billing.service";
import { isPermanent } from "./periods";
import { applyPaidOrder, findOrder, findOrderForUser, insertPayment, markOrderFailed } from "./payments.repository";

/** The payment doesn't match its order (amount, currency or order id). Retrying won't help. */
export class PaymentMismatch extends Error {}

// ---- Checkout (API, the user is waiting) -----------------------------------

export async function startCheckout(user: { id: string; name: string; email: string }, plan: PaidPlanId) {
  if (!razorpay.razorpayEnabled()) throw new HttpError(503, "Payments aren't set up on this server yet.", "payments_disabled");
  await rateLimit(`order:${user.id}`, 10, 3600, "checkout attempts an hour");
  if (isPermanent(await currentPlan(user.id))) throw new HttpError(409, "You already have Power for good from your Lifetime purchase. There's nothing more to buy.");

  const amount = PLANS[plan].pricePaise;
  const { orderId } = await razorpay.createOrder(amount, { userId: user.id, plan });
  await insertPayment(user.id, plan, amount, orderId);
  return { orderId, amount, currency: "INR", keyId: razorpay.razorpayKeyId(), name: user.name, email: user.email };
}

/** Called by the browser after Checkout succeeds. Safe to call twice, and safe to race the webhook. */
export async function confirmCheckout(userId: string, input: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) {
  const order = await findOrderForUser(userId, input.razorpay_order_id);
  if (!order) throw new HttpError(404, "That order isn't yours.");
  if (!razorpay.checkoutSignatureValid(input.razorpay_order_id, input.razorpay_payment_id, input.razorpay_signature)) {
    throw new HttpError(400, "Payment signature didn't match. You were not charged for a plan change; contact support if money left your account.", "bad_signature");
  }
  try {
    const result = await fulfillPayment(input.razorpay_order_id, input.razorpay_payment_id);
    return { plan: result?.plan ?? order.plan };
  } catch (err) {
    if (err instanceof PaymentMismatch) throw new HttpError(400, "That payment doesn't match your order. Contact support if money left your account.", "payment_mismatch");
    console.error("confirm checkout failed", err);
    throw new HttpError(502, "We couldn't confirm the payment yet. If money left your account, your plan updates within a few minutes.", "payment_pending");
  }
}

// ---- Fulfilment (shared by checkout and the webhook) ------------------------

/**
 * Check the payment with Razorpay, capture it if needed, and apply the plan once.
 * Returns null for an order we don't know (for example, the account was deleted).
 */
export async function fulfillPayment(orderId: string, paymentId: string) {
  const order = await findOrder(orderId);
  if (!order) return null;
  if (order.status === "paid") return { plan: order.plan, already: true };

  let payment = await razorpay.fetchPayment(paymentId);
  if (payment.orderId !== orderId || payment.amountPaise !== order.amountPaise || payment.currency !== "INR") {
    throw new PaymentMismatch(`Payment ${paymentId} does not match order ${orderId}.`);
  }
  if (payment.status === "authorized") payment = await razorpay.capturePayment(paymentId, order.amountPaise);
  if (payment.status !== "captured") throw new Error(`Payment ${paymentId} is ${payment.status}.`);

  return applyPaidOrder(orderId, paymentId, new Date());
}

// ---- Webhook ------------------------------------------------------------------

/**
 * Check the signature and hand the event to Inngest; the work happens there, so
 * Razorpay gets a quick answer. Returns the HTTP status to reply with.
 */
export async function receiveWebhook(rawBody: string, signature: string, eventId: string | null): Promise<200 | 400> {
  if (!razorpay.webhookSignatureValid(rawBody, signature)) return 400;

  let body: { event?: string; payload?: { payment?: { entity?: { id?: string; order_id?: string } } } };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return 400;
  }
  const p = body.payload?.payment?.entity;
  const parsed = paymentEventData.safeParse({ event: body.event, orderId: p?.order_id, paymentId: p?.id });
  if (!parsed.success) return 200; // An event we don't act on.

  const data = parsed.data;
  await inngest.send(paymentEventReceived.create(data, { id: `rzp-${eventId ?? `${data.event}-${data.paymentId}`}` }));
  return 200;
}

/** Inngest: act on a verified webhook event. */
export async function handlePaymentEvent(data: PaymentEvent) {
  if (data.event === "payment.failed") {
    await markOrderFailed(data.orderId);
    return { status: "marked_failed" };
  }
  try {
    const result = await fulfillPayment(data.orderId, data.paymentId);
    if (!result) {
      console.error(`razorpay: paid order ${data.orderId} (payment ${data.paymentId}) isn't in the database; refund it by hand`);
      return { status: "unknown_order" };
    }
    return { status: result.already ? "already_paid" : "fulfilled", plan: result.plan };
  } catch (err) {
    if (err instanceof PaymentMismatch) throw new NonRetriableError(err.message);
    throw err;
  }
}
