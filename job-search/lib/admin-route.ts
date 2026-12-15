import "server-only";
import { connection, NextResponse } from "next/server";
import { requireAdmin } from "./admin";
import { toErrorResponse } from "./api";

export function adminRoute<P = Record<string, string>, T = unknown>(fn: (ctx: { req: Request; params: P }) => Promise<T>) {
  return async (req: Request, routeCtx: { params: Promise<P> }) => {
    await connection();
    try {
      await requireAdmin();
      return NextResponse.json({ data: await fn({ req, params: await routeCtx.params }) });
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}
