import "server-only";
import { connection, NextResponse } from "next/server";
import { requireAdmin } from "@/server/modules/admin/admin.service";
import type { SessionUser } from "./session";
import { toErrorResponse } from "./api";

/** Like authed(), for admin-only routes. Non-admins get 404. */
export function adminRoute<P = Record<string, string>, T = unknown>(fn: (ctx: { req: Request; params: P; admin: SessionUser }) => Promise<T>) {
  return async (req: Request, routeCtx: { params: Promise<P> }) => {
    await connection();
    try {
      const admin = await requireAdmin();
      return NextResponse.json({ data: await fn({ req, params: await routeCtx.params, admin }) });
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}
