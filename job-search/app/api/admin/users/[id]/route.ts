import { z } from "zod";
import { adminRoute } from "@/lib/admin-route";
import { parseJson } from "@/lib/api";
import { changeUser, userDetail } from "@/server/modules/admin/admin.service";

const credit = z.number().int().min(0).max(100_000);
const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("plan"), plan: z.enum(["free", "student", "pro", "power"]), days: z.number().int().min(1).max(3650).default(30) }),
  z.object({ action: z.literal("credits"), site: credit, email: credit, draft: credit, resume_scan: credit }),
  z.object({ action: z.literal("block"), reason: z.string().trim().max(300).optional() }),
  z.object({ action: z.literal("unblock") }),
]);

export const GET = adminRoute<{ id: string }>(({ params }) => userDetail(params.id));

export const PATCH = adminRoute<{ id: string }>(async ({ req, params, admin }) => changeUser(admin, params.id, await parseJson(req, action)));
