import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { activityInput } from "@/lib/validators";
import { logCallOrNote } from "@/server/modules/pipeline/pipeline.service";

export const POST = authed<{ id: string }>(async ({ user, params, req }) =>
  logCallOrNote(user.id, z.uuid().parse(params.id), await parseJson(req, activityInput)),
);
