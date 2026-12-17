import { listUsers } from "@/server/modules/admin/admin.service";
import { adminRoute } from "@/lib/admin-route";

export const GET = adminRoute(({ req }) => listUsers((new URL(req.url).searchParams.get("q") ?? "").slice(0, 100)));
