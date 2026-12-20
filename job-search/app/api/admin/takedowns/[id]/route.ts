import { z } from "zod";
import { adminRoute } from "@/lib/admin-route";
import { parseJson } from "@/lib/api";
import { decideTakedown } from "@/server/modules/directory/directory.service";

const body = z.object({ status: z.enum(["honored", "rejected"]) });

export const POST = adminRoute<{ id: string }>(async ({ req, params }) => decideTakedown(z.uuid().parse(params.id), (await parseJson(req, body)).status));
