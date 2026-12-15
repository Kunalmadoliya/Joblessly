import { and, eq } from "drizzle-orm";
import { authed, HttpError, parseJson } from "@/lib/api";
import { fulfillOrder, verifyCheckoutSignature } from "@/lib/billing/razorpay";
import { db } from "@/lib/db";
import { payments } from "@/lib/db/schema";
import { verifyInput } from "@/lib/validators";

export const POST = authed(async ({ user, req }) => {
  const input = await parseJson(req, verifyInput);
  const order = await db.query.payments.findFirst({ where: and(eq(payments.razorpayOrderId, input.razorpay_order_id), eq(payments.userId, user.id)) });
  if (!order) throw new HttpError(404, "That order isn't yours.");
  if (!verifyCheckoutSignature(input.razorpay_order_id, input.razorpay_payment_id, input.razorpay_signature)) {
    throw new HttpError(400, "Payment signature didn't match. You were not charged for a plan change; contact support if money left your account.", "bad_signature");
  }
  const result = await fulfillOrder(input.razorpay_order_id, input.razorpay_payment_id);
  return { plan: result.plan };
});
