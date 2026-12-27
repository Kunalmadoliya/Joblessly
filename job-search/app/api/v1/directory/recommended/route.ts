import { authed } from "@/lib/api";
import { requireAdmin } from "@/server/modules/admin/admin.service";
import { recommended } from "@/server/modules/directory/directory.service";

export const GET = authed(async () => recommended((await requireAdmin()).id));
