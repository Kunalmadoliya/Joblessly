import { overview } from "@/server/modules/admin/admin.service";
import { adminRoute } from "@/lib/admin-route";

export const GET = adminRoute(() => overview());
