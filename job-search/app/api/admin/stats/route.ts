import { dailySeries } from "@/server/modules/admin/admin.service";
import { adminRoute } from "@/lib/admin-route";

export const GET = adminRoute(() => dailySeries());
