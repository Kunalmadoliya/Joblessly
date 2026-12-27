import { authed } from "@/lib/api";
import { requireAdmin } from "@/server/modules/admin/admin.service";
import { trending } from "@/server/modules/directory/directory.service";

export const GET = authed(async () => trending((await requireAdmin()).id));
