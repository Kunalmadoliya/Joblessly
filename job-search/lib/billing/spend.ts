import "server-only";
import { HttpError } from "../api";
import { METER_LABEL, PLANS, type Meter } from "./plans";
import { reserve, usage } from "./quota";

export async function spend(userId: string, meter: Meter, amount = 1): Promise<string> {
  const key = await reserve(userId, meter, amount);
  if (key) return key;
  const u = await usage(userId);
  const m = u.meters[meter];
  const left = Math.max(0, m.limit - m.used);
  const when = new Date(u.resetsAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const label = METER_LABEL[meter];
  const msg =
    left > 0
      ? `You have ${left} ${left === 1 ? label.one : label.many} left. Recharge to do more, or try fewer.`
      : `You've used all ${m.limit} ${label.many} on the ${PLANS[u.plan].name} plan. Recharge for more, or wait until ${when}.`;
  throw new HttpError(402, msg, "quota_exceeded");
}
