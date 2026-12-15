import { listUsers } from "@/lib/admin";
import { adminRoute } from "@/lib/admin-route";

export const GET = adminRoute(({ req }) => listUsers((new URL(req.url).searchParams.get("q") ?? "").slice(0, 100)));
