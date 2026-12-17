import { z } from "zod";
import { HttpError } from "@/lib/api";
import { publish } from "@/server/realtime/publish";
import type { activityInput, pipelinePatch } from "@/lib/validators";
import { dismissPendingForEntry } from "@/server/modules/callbacks/callbacks.repository";
import { scheduleCallback } from "@/server/modules/callbacks/callbacks.service";
import {
  deleteEntry,
  findEntry,
  findFollowUpDays,
  insertActivity,
  listBoard,
  updateEntry,
  upsertEntry,
  type ActivityKind,
} from "./pipeline.repository";
import { describeMove, followUpAt, isClosed, statusAfterCall, type PipelineStatus } from "./transitions";

export type { PipelineStatus } from "./transitions";
export type { PipelineRow } from "./pipeline.repository";

export const listPipeline = (userId: string) => listBoard(userId);

/** Put a company on the user's board (or return the existing entry). */
export const ensureEntry = (userId: string, companyId: string, contactId?: string | null) => upsertEntry(userId, companyId, contactId ?? null);

export const logActivity = (userId: string, entryId: string, kind: ActivityKind, body: string, meta?: Record<string, unknown>) =>
  insertActivity(userId, entryId, kind, body, meta);

async function requireEntry(userId: string, entryId: string) {
  const entry = await findEntry(userId, entryId);
  if (!entry) throw new HttpError(404, "That entry isn't on your board.");
  return entry;
}

/**
 * Move a company to a new status: set or clear the follow-up date, record the move,
 * cancel call-backs once a decision is made, and tell open tabs.
 */
export async function moveEntry(userId: string, entryId: string, status: PipelineStatus, reason: string) {
  const entry = await findEntry(userId, entryId);
  if (!entry) return null;
  if (entry.status === status) return entry;

  const updated = await updateEntry(userId, entryId, { status, nextFollowUpAt: followUpAt(status, await findFollowUpDays(userId), new Date()) });
  await insertActivity(userId, entryId, "status_change", describeMove(entry.status, status, reason), { from: entry.status, to: status });
  if (isClosed(status)) {
    const cancelled = await dismissPendingForEntry(userId, entryId);
    if (cancelled) await insertActivity(userId, entryId, "note", `Cancelled ${cancelled} call-back reminder${cancelled > 1 ? "s" : ""}.`);
  }
  await publish(userId, { type: "pipeline.changed", entryId, status, reason });
  return updated;
}

/** Edit an entry from the board: status, notes, follow-up date. */
export async function patchEntry(userId: string, entryId: string, patch: z.infer<typeof pipelinePatch>) {
  await requireEntry(userId, entryId);
  if (patch.status) await moveEntry(userId, entryId, patch.status, "moved by you");
  if (patch.notes !== undefined || patch.nextFollowUpAt !== undefined) {
    await updateEntry(userId, entryId, {
      ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
      ...(patch.nextFollowUpAt !== undefined ? { nextFollowUpAt: patch.nextFollowUpAt ? new Date(patch.nextFollowUpAt) : null } : {}),
    });
  }
  return { ok: true };
}

export async function removeEntry(userId: string, entryId: string) {
  await deleteEntry(userId, entryId);
  return { ok: true };
}

/** Log a call or note. A missed call can schedule a call-back. */
export async function logCallOrNote(userId: string, entryId: string, input: z.infer<typeof activityInput>) {
  const entry = await requireEntry(userId, entryId);
  const missed = input.kind === "call" && input.noAnswer === true;
  await insertActivity(userId, entryId, input.kind, missed ? `No answer. ${input.body}` : input.body, missed ? { answered: false } : undefined);

  if (input.kind === "call") {
    const next = statusAfterCall(entry.status);
    if (next) await moveEntry(userId, entryId, next, missed ? "call attempted" : "call logged");
  }
  if (missed && input.callBackInMinutes && !isClosed(entry.status)) {
    const cb = await scheduleCallback(userId, entryId, input.callBackInMinutes, input.body);
    return { ok: true, callbackAt: cb.dueAt.toISOString() };
  }
  return { ok: true, callbackAt: null };
}

/** Schedule a call-back from the board. */
export async function addCallback(userId: string, entryId: string, inMinutes: number, note: string) {
  const entry = await requireEntry(userId, entryId);
  if (isClosed(entry.status)) throw new HttpError(409, "This company is already selected or rejected, so there's nothing to call back about.");
  const cb = await scheduleCallback(userId, entryId, inMinutes, note);
  return { id: cb.id, dueAt: cb.dueAt.toISOString() };
}
