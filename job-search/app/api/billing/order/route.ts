import { authed, HttpError, parseJson } from "@/lib/api";
import { currentPlan } from "@/server/modules/billing/billing.service";
import { createOrder } from "@/lib/billing/razorpay";
import { features } from "@/lib/env";
import { rateLimit } from "@/lib/ratelimit";
import { orderInput } from "@/lib/validators";

export const POST = authed(async ({ user, req }) => {
  const { plan } = await parseJson(req, orderInput);
  if (!features.razorpay()) throw new HttpError(503, "Payments aren't set up on this server yet.", "payments_disabled");
  await rateLimit(`order:${user.id}`, 10, 3600, "checkout attempts an hour");
  const current = await currentPlan(user.id);
  if (current.plan === "lifetime") throw new HttpError(409, "You already have Lifetime. There's nothing more to buy.");
  const order = await createOrder(user.id, plan);
  return { ...order, name: user.name, email: user.email };
});
