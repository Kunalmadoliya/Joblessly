import { z } from "zod";
import { authed } from "@/lib/api";
import { requireAdmin } from "@/server/modules/admin/admin.service";
import { addFromDirectory } from "@/server/modules/directory/directory.service";

export const POST = authed<{ id: string }>(async ({ params }) => addFromDirectory((await requireAdmin()).id, z.uuid().parse(params.id)));
