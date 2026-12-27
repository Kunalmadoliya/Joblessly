import { authed } from "@/lib/api";
import { requireAdmin } from "@/server/modules/admin/admin.service";
import { underContacted } from "@/server/modules/directory/directory.service";

export const GET = authed(async () => underContacted((await requireAdmin()).id));
