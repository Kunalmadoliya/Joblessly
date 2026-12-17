import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { pipelinePatch } from "@/lib/validators";
import { patchEntry, removeEntry } from "@/server/modules/pipeline/pipeline.service";

export const PATCH = authed<{ id: string }>(async ({ user, params, req }) =>
  patchEntry(user.id, z.uuid().parse(params.id), await parseJson(req, pipelinePatch)),
);

export const DELETE = authed<{ id: string }>(async ({ user, params }) => removeEntry(user.id, z.uuid().parse(params.id)));
