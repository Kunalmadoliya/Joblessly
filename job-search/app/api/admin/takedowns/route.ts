import { adminRoute } from "@/lib/admin-route";
import { listTakedowns } from "@/server/modules/directory/directory.repository";

// Takedown requests waiting for a decision.
export const GET = adminRoute(async () => ({ items: await listTakedowns("pending") }));
