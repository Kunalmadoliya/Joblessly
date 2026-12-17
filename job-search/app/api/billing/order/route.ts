import { authed, parseJson } from "@/lib/api";
import { orderInput } from "@/lib/validators";
import { startCheckout } from "@/server/modules/billing/payments.service";

export const POST = authed(async ({ user, req }) => {
  const { plan } = await parseJson(req, orderInput);
  return startCheckout(user, plan);
});
