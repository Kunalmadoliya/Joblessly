import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { env, features } from "@/lib/env";

// Thin wrapper around the Razorpay SDK and its signatures. No business rules here.

const g = globalThis as unknown as { __rzp?: Razorpay };
function client() {
  g.__rzp ??= new Razorpay({ key_id: env().RAZORPAY_KEY_ID, key_secret: env().RAZORPAY_KEY_SECRET });
  return g.__rzp;
}

export const razorpayEnabled = () => features.razorpay();
export const razorpayKeyId = () => env().RAZORPAY_KEY_ID;

export async function createOrder(amountPaise: number, notes: Record<string, string>) {
  const order = await client().orders.create({
    amount: amountPaise,
    currency: "INR",
    receipt: `jh_${Date.now().toString(36)}`,
    notes,
  });
  return { orderId: order.id };
}

export type RemotePayment = { orderId: string; amountPaise: number; currency: string; status: string };

export async function fetchPayment(paymentId: string): Promise<RemotePayment> {
  const p = await client().payments.fetch(paymentId);
  return { orderId: String(p.order_id), amountPaise: Number(p.amount), currency: String(p.currency), status: String(p.status) };
}

/**
 * Capture an authorized payment. If the capture call fails (for example, the webhook
 * captured it a moment earlier), read the payment again and return what it is now.
 */
export async function capturePayment(paymentId: string, amountPaise: number): Promise<RemotePayment> {
  try {
    await client().payments.capture(paymentId, amountPaise, "INR");
  } catch {
    // Fall through: the re-read below says whether it's captured.
  }
  return fetchPayment(paymentId);
}

function hmacMatches(secret: string, payload: string, signature: string) {
  if (!secret) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(payload).digest("hex"), "utf8");
  const given = Buffer.from(signature, "utf8");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** The signature Checkout returns to the browser after a payment. */
export const checkoutSignatureValid = (orderId: string, paymentId: string, signature: string) =>
  hmacMatches(env().RAZORPAY_KEY_SECRET, `${orderId}|${paymentId}`, signature);

/** The x-razorpay-signature header on a webhook. False if no webhook secret is set. */
export const webhookSignatureValid = (rawBody: string, signature: string) =>
  hmacMatches(env().RAZORPAY_WEBHOOK_SECRET, rawBody, signature);
