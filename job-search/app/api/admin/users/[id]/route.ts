import { eq } from "drizzle-orm";
import { z } from "zod";
import { isAdminEmail, setBlocked, setExtras, setPlan, userDetail } from "@/lib/admin";
import { adminRoute } from "@/lib/admin-route";
import { HttpError, parseJson } from "@/lib/api";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";

const credit = z.number().int().min(0).max(100_000);
const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("plan"), plan: z.enum(["free", "pro", "lifetime"]), days: z.number().int().min(1).max(3650).default(30) }),
  z.object({ action: z.literal("credits"), site: credit, email: credit, ai: credit }),
  z.object({ action: z.literal("block"), reason: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("unblock") }),
]);

export const GET = adminRoute<{ id: string }>(({ params }) => userDetail(params.id));

export const PATCH = adminRoute<{ id: string }>(async ({ req, params }) => {
  const body = await parseJson(req, action);
  if (body.action === "plan") await setPlan(params.id, body.plan, body.days);
  if (body.action === "credits") await setExtras(params.id, body);
  if (body.action === "block") {
    const target = await db.query.user.findFirst({ where: eq(user.id, params.id), columns: { email: true } });
    if (!target) throw new HttpError(404, "No such user.");
    if (isAdminEmail(target.email)) throw new HttpError(400, "Admins can't be blocked here. Remove them from ADMIN_EMAILS first.");
    await setBlocked(params.id, true, body.reason ?? null);
  }
  if (body.action === "unblock") await setBlocked(params.id, false, null);
  return { ok: true };
});
