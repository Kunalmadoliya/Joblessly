import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { sendInput } from "@/lib/validators";
import { approveJob } from "@/server/modules/autopilot/autopilot.service";

export const POST = authed<{ id: string }>(async ({ user, params, req }) => approveJob(user.id, z.uuid().parse(params.id), await parseJson(req, sendInput)));
