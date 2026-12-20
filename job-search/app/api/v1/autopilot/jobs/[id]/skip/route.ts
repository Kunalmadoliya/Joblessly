import { z } from "zod";
import { authed } from "@/lib/api";
import { skipJob } from "@/server/modules/autopilot/autopilot.service";

export const POST = authed<{ id: string }>(async ({ user, params }) => skipJob(user.id, z.uuid().parse(params.id)));
