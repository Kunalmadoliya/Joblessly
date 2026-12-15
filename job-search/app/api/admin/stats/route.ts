import { dailySeries } from "@/lib/admin";
import { adminRoute } from "@/lib/admin-route";

export const GET = adminRoute(() => dailySeries());
