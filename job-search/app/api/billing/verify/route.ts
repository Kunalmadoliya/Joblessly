import { authed, parseJson } from "@/lib/api";
import { verifyInput } from "@/lib/validators";
import { confirmCheckout } from "@/server/modules/billing/payments.service";

export const POST = authed(async ({ user, req }) => confirmCheckout(user.id, await parseJson(req, verifyInput)));
