import { HttpError } from "@/lib/api";
import { publish } from "@/server/realtime/publish";
import { inngest } from "@/server/inngest/client";
import { callbackScheduled } from "@/server/inngest/events";
import { insertActivity } from "@/server/modules/pipeline/pipeline.repository";
import { isClosed } from "@/server/modules/pipeline/transitions";
import {
  claimDueCallback,
  countCallbacksForEntry,
  findBestPhone,
  findEntryCompany,
  insertCallback,
  listPendingCallbacks,
  rescheduleCallback,
  setCallbackStatus,
} from "./callbacks.repository";

export type { CallbackRow } from "./callbacks.repository";

const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000);

async function wakeAt(callbackId: string, userId: string, dueAt: Date) {
  await inngest.send(callbackScheduled.create({ callbackId, userId, dueAt: dueAt.toISOString() }, { id: `cb-${callbackId}-${dueAt.getTime()}` }));
}

export async function scheduleCallback(userId: string, entryId: string, inMinutes: number, note = "", attempt?: number) {
  const n = attempt ?? (await countCallbacksForEntry(userId, entryId)) + 1;
  const row = await insertCallback(userId, entryId, minutesFromNow(inMinutes), note, n);
  await wakeAt(row.id, userId, row.dueAt);
  return row;
}

export async function snoozeCallback(userId: string, id: string, inMinutes: number) {
  const row = await rescheduleCallback(userId, id, minutesFromNow(inMinutes));
  if (!row) throw new HttpError(404, "That reminder doesn't exist.");
  await wakeAt(row.id, userId, row.dueAt);
  return row;
}

export async function closeCallback(userId: string, id: string, status: "done" | "dismissed") {
  const row = await setCallbackStatus(userId, id, status);
  if (!row) throw new HttpError(404, "That reminder doesn't exist.");
  return row;
}

export const listCallbacks = (userId: string) => listPendingCallbacks(userId);

export async function notifyCallbackDue(userId: string, callbackId: string) {
  const cb = await claimDueCallback(userId, callbackId, new Date());
  if (!cb) return { notified: false };
  const company = await findEntryCompany(userId, cb.entryId);
  if (!company || isClosed(company.status)) return { notified: false };

  await insertActivity(userId, cb.entryId, "note", `Call-back reminder: try ${company.name} again${cb.note ? ` (${cb.note})` : ""}.`);
  await publish(userId, {
    type: "callback.due",
    callbackId: cb.id,
    entryId: cb.entryId,
    companyId: company.companyId,
    companyName: company.name,
    phone: await findBestPhone(company.companyId),
    note: cb.note,
    attempt: cb.attempt,
  });
  return { notified: true };
}
