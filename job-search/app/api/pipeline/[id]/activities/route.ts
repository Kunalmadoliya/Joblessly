import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { authed, HttpError, parseJson } from "@/lib/api";
import { scheduleCallback } from "@/lib/callbacks";
import { db } from "@/lib/db";
import { callbacks, pipelineEntries } from "@/lib/db/schema";
import { logActivity, moveEntry } from "@/lib/pipeline";
import { activityInput } from "@/lib/validators";

export const POST = authed<{ id: string }>(async ({ user, params, req }) => {
  const id = z.uuid().parse(params.id);
  const input = await parseJson(req, activityInput);
  const entry = await db.query.pipelineEntries.findFirst({ where: and(eq(pipelineEntries.id, id), eq(pipelineEntries.userId, user.id)) });
  if (!entry) throw new HttpError(404, "That entry isn't on your board.");

  const missed = input.kind === "call" && input.noAnswer;
  await logActivity(user.id, id, input.kind, missed ? `No answer. ${input.body}` : input.body, missed ? { answered: false } : undefined);
  if (input.kind === "call" && entry.status === "to_call") await moveEntry(user.id, id, "called", missed ? "call attempted" : "call logged");

  if (missed && input.callBackInMinutes) {
    const previous = await db.$count(callbacks, eq(callbacks.entryId, id));
    const cb = await scheduleCallback(user.id, id, input.callBackInMinutes, input.body, previous + 1);
    return { ok: true, callbackAt: cb.dueAt.toISOString() };
  }
  return { ok: true, callbackAt: null };
});
