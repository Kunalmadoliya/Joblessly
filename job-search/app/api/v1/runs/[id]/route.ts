import { z } from "zod";
import { authed } from "@/lib/api";
import { getRun } from "@/server/modules/runs/runs.service";

export const GET = authed<{ id: string }>(async ({ user, params }) => getRun(user.id, z.uuid().parse(params.id)));
