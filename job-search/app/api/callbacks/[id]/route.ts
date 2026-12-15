import { z } from "zod";
import { authed, HttpError, parseJson } from "@/lib/api";
import { closeCallback, snoozeCallback } from "@/lib/callbacks";
import { callbackAction } from "@/lib/validators";

export const PATCH = authed<{ id: string }>(async ({ user, params, req }) => {
  const id = z.uuid().parse(params.id);
  const input = await parseJson(req, callbackAction);
  const row =
    input.action === "snooze"
      ? await snoozeCallback(user.id, id, input.inMinutes)
      : await closeCallback(user.id, id, input.action === "done" ? "done" : "dismissed");
  if (!row) throw new HttpError(404, "That reminder doesn't exist.");
  return { ok: true, dueAt: row.dueAt.toISOString() };
});
