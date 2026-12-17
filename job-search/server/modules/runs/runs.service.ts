import "server-only";
import { HttpError } from "@/lib/api";
import { refund } from "@/server/modules/billing/billing.service";
import { findRun, markRunFailed } from "./runs.repository";

/** What the browser sees while it waits on a run. */
export async function getRun(userId: string, runId: string) {
  const run = await findRun(userId, runId);
  if (!run) throw new HttpError(404, "That task doesn't exist.");
  return { id: run.id, kind: run.kind, status: run.status, result: run.result, error: run.error };
}

/** Called once, after the last retry fails: show a safe message and give the credit back. */
export async function failRun(userId: string, runId: string, message: string) {
  const row = await markRunFailed(userId, runId, message);
  if (row?.creditKey) await refund(userId, row.creditKey).catch(() => undefined);
}
