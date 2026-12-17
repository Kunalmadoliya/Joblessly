import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { callbackAction } from "@/lib/validators";
import { closeCallback, snoozeCallback } from "@/server/modules/callbacks/callbacks.service";

export const PATCH = authed<{ id: string }>(async ({ user, params, req }) => {
  const id = z.uuid().parse(params.id);
  const input = await parseJson(req, callbackAction);
  const row =
    input.action === "snooze"
      ? await snoozeCallback(user.id, id, input.inMinutes)
      : await closeCallback(user.id, id, input.action === "done" ? "done" : "dismissed");
  return { ok: true, dueAt: row.dueAt.toISOString() };
});
