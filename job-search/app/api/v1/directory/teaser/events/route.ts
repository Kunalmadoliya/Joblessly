import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { trackTeaser } from "@/server/modules/directory/directory.service";

const body = z.object({ event: z.enum(["teaser_viewed", "teaser_dismissed", "upgrade_clicked"]) });

export const POST = authed(async ({ user, req }) => trackTeaser(user.id, (await parseJson(req, body)).event));
