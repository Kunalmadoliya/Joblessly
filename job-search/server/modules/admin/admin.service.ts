import "server-only";
import { HttpError } from "@/lib/api";
import { planFromDb, type PlanId } from "@/lib/billing/plans";
import { env } from "@/lib/env";
import { getSessionUser, type SessionUser } from "@/lib/session";
import { usage } from "@/server/modules/billing/billing.service";
import {
  dailySeries,
  findEntitlement,
  findUserBasics,
  insertAdminAction,
  listAdminActions,
  setBlockedRow,
  setExtrasRow,
  setPlanRow,
  userTotals,
} from "./admin.repository";

export { dailySeries, listUsers, overview, recentPayments } from "./admin.repository";
export type { AdminPayment, AdminUser, DayPoint, Overview } from "./admin.repository";

// ---- Access -------------------------------------------------------------------

export function isAdminEmail(email: string) {
  return env()
    .ADMIN_EMAILS.split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(email.toLowerCase());
}

/** The signed-in admin. Anyone else gets 404, so the admin area doesn't reveal itself. */
export async function requireAdmin() {
  const u = await getSessionUser();
  if (!u) throw new HttpError(401, "Sign in to continue.", "unauthorized");
  if (!isAdminEmail(u.email)) throw new HttpError(404, "Not found.");
  return u;
}

// ---- Reads ----------------------------------------------------------------------

export async function userDetail(id: string) {
  const u = await findUserBasics(id);
  if (!u) throw new HttpError(404, "No such user.");
  const [ent, credits, series, totals, actions] = await Promise.all([findEntitlement(id), usage(id), dailySeries(id), userTotals(id), listAdminActions(id)]);
  return {
    user: u,
    plan: ent ? planFromDb(ent.plan) : "free",
    periodEnd: ent && ent.plan !== "lifetime" ? ent.periodEnd : null,
    extras: { site: ent?.extraSite ?? 0, email: ent?.extraEmail ?? 0, ai: ent?.extraAi ?? 0 },
    credits,
    series,
    totals,
    /** The latest admin changes to this user, newest first. */
    actions,
  };
}
export type UserDetail = Awaited<ReturnType<typeof userDetail>>;

// ---- Changes (each one is recorded) ---------------------------------------------

export type AdminChange =
  | { action: "plan"; plan: PlanId; days: number }
  | { action: "credits"; site: number; email: number; ai: number }
  | { action: "block"; reason?: string }
  | { action: "unblock" };

export async function changeUser(admin: SessionUser, targetId: string, change: AdminChange) {
  const target = await findUserBasics(targetId);
  if (!target) throw new HttpError(404, "No such user.");

  let detail: Record<string, unknown>;
  switch (change.action) {
    case "plan": {
      const before = await findEntitlement(targetId);
      await setPlanRow(targetId, change.plan, change.days);
      detail = { from: before ? planFromDb(before.plan) : "free", to: change.plan, ...(change.plan !== "free" ? { days: change.days } : {}) };
      break;
    }
    case "credits": {
      const before = await findEntitlement(targetId);
      const extras = { site: change.site, email: change.email, ai: change.ai };
      await setExtrasRow(targetId, extras);
      detail = { from: { site: before?.extraSite ?? 0, email: before?.extraEmail ?? 0, ai: before?.extraAi ?? 0 }, to: extras };
      break;
    }
    case "block":
      if (isAdminEmail(target.email)) throw new HttpError(400, "Admins can't be blocked here. Remove them from ADMIN_EMAILS first.");
      await setBlockedRow(targetId, true, change.reason ?? null);
      detail = { reason: change.reason ?? null };
      break;
    case "unblock":
      await setBlockedRow(targetId, false, null);
      detail = {};
      break;
  }
  await insertAdminAction({ adminUserId: admin.id, adminEmail: admin.email, targetUserId: targetId, action: change.action, detail });
  return { ok: true };
}
