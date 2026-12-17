import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { backgroundRuns } from "@/lib/db/schema";

// Database access for background runs. Every query is scoped by userId.

export type RunRow = typeof backgroundRuns.$inferSelect;
export type RunKind = RunRow["kind"];

export async function createRun(userId: string, kind: RunKind, input: Record<string, unknown>, creditKey: string | null) {
  const [row] = await db.insert(backgroundRuns).values({ userId, kind, input, creditKey }).returning();
  return row;
}

export async function findRun(userId: string, id: string): Promise<RunRow | null> {
  return (await db.query.backgroundRuns.findFirst({ where: and(eq(backgroundRuns.id, id), eq(backgroundRuns.userId, userId)) })) ?? null;
}

export async function markRunRunning(userId: string, id: string) {
  await db
    .update(backgroundRuns)
    .set({ status: "running" })
    .where(and(eq(backgroundRuns.id, id), eq(backgroundRuns.userId, userId), eq(backgroundRuns.status, "queued")));
}

export async function markRunDone(userId: string, id: string, result: Record<string, unknown>) {
  await db
    .update(backgroundRuns)
    .set({ status: "done", result, error: null })
    .where(and(eq(backgroundRuns.id, id), eq(backgroundRuns.userId, userId)));
}

/** Mark failed, only if not already finished. Returns the row if this call changed it. */
export async function markRunFailed(userId: string, id: string, error: string) {
  const [row] = await db
    .update(backgroundRuns)
    .set({ status: "failed", error })
    .where(and(eq(backgroundRuns.id, id), eq(backgroundRuns.userId, userId), inArray(backgroundRuns.status, ["queued", "running"])))
    .returning();
  return row ?? null;
}
