import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { authed, HttpError, parseJson } from "@/lib/api";
import { scheduleCallback } from "@/lib/callbacks";
import { db } from "@/lib/db";
import { pipelineEntries } from "@/lib/db/schema";
import { callbackInput } from "@/lib/validators";

export const POST = authed<{ id: string }>(async ({ user, params, req }) => {
  const id = z.uuid().parse(params.id);
  const input = await parseJson(req, callbackInput);
  const entry = await db.query.pipelineEntries.findFirst({ where: and(eq(pipelineEntries.id, id), eq(pipelineEntries.userId, user.id)) });
  if (!entry) throw new HttpError(404, "That entry isn't on your board.");
  const cb = await scheduleCallback(user.id, id, input.inMinutes, input.note);
  return { id: cb.id, dueAt: cb.dueAt.toISOString() };
});
