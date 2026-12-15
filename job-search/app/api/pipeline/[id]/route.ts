import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { authed, HttpError, parseJson } from "@/lib/api";
import { db } from "@/lib/db";
import { pipelineEntries } from "@/lib/db/schema";
import { moveEntry } from "@/lib/pipeline";
import { pipelinePatch } from "@/lib/validators";

export const PATCH = authed<{ id: string }>(async ({ user, params, req }) => {
  const id = z.uuid().parse(params.id);
  const patch = await parseJson(req, pipelinePatch);
  const owned = await db.query.pipelineEntries.findFirst({ where: and(eq(pipelineEntries.id, id), eq(pipelineEntries.userId, user.id)) });
  if (!owned) throw new HttpError(404, "That entry isn't on your board.");
  if (patch.status) await moveEntry(user.id, id, patch.status, "moved by you");
  if (patch.notes !== undefined || patch.nextFollowUpAt !== undefined) {
    await db
      .update(pipelineEntries)
      .set({
        ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
        ...(patch.nextFollowUpAt !== undefined ? { nextFollowUpAt: patch.nextFollowUpAt ? new Date(patch.nextFollowUpAt) : null } : {}),
      })
      .where(eq(pipelineEntries.id, id));
  }
  return { ok: true };
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  const id = z.uuid().parse(params.id);
  await db.delete(pipelineEntries).where(and(eq(pipelineEntries.id, id), eq(pipelineEntries.userId, user.id)));
  return { ok: true };
});
