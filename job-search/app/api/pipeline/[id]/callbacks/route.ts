import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { callbackInput } from "@/lib/validators";
import { addCallback } from "@/server/modules/pipeline/pipeline.service";

export const POST = authed<{ id: string }>(async ({ user, params, req }) => {
  const { inMinutes, note } = await parseJson(req, callbackInput);
  return addCallback(user.id, z.uuid().parse(params.id), inMinutes, note);
});
