
import { eq } from "drizzle-orm";
import { bestPhone } from "@/lib/callbacks";
import { db } from "@/lib/db";
import { callbacks, companies, pipelineEntries } from "@/lib/db/schema";
import { logActivity } from "@/lib/pipeline";

import { publish } from "@/lib/queue/events";

/** Tell the user a call-back is due. Skips it if it was closed or snoozed to a later time. */
export async function notifyCallbackDue(callbackId: string) {
  const cb = await db.query.callbacks.findFirst({ where: eq(callbacks.id, callbackId) });
  if (!cb || cb.status !== "pending" || cb.dueAt.getTime() > Date.now() + 5_000) return;
  const [row] = await db
    .select({ companyId: companies.id, name: companies.name })
    .from(pipelineEntries)
    .innerJoin(companies, eq(companies.id, pipelineEntries.companyId))
    .where(eq(pipelineEntries.id, cb.entryId));
  if (!row) return;
  await db.update(callbacks).set({ notifiedAt: new Date() }).where(eq(callbacks.id, cb.id));
  await logActivity(cb.userId, cb.entryId, "note", `Call-back reminder: try ${row.name} again${cb.note ? ` (${cb.note})` : ""}.`);
  await publish(cb.userId, {
    type: "callback.due",
    callbackId: cb.id,
    entryId: cb.entryId,
    companyId: row.companyId,
    companyName: row.name,
    phone: await bestPhone(row.companyId),
    note: cb.note,
    attempt: cb.attempt,
  });
}
