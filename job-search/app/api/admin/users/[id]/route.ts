import { setPlan } from "@/lib/admin";
import { adminRoute } from "@/lib/admin-route";
import { parseJson } from "@/lib/api";
import { adminPlanInput } from "@/lib/validators";

export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) => {
  const { plan, days } = await parseJson(req, adminPlanInput);
  await setPlan(params.id, plan, days);
  return { ok: true };
});
