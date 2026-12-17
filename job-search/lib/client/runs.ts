import { api, ApiError } from "./api";

type RunStatus<T> = { id: string; status: "queued" | "running" | "done" | "failed"; result: T | null; error: string | null };

const POLL_MS = 1000;

/** Start a background run and wait for its result, so callers can await it like a normal request. */
export async function runAndWait<T>(start: () => Promise<{ runId: string }>, giveUpAfterMs = 3 * 60_000): Promise<T> {
  const { runId } = await start();
  const deadline = Date.now() + giveUpAfterMs;
  for (;;) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    const run = await api<RunStatus<T>>(`/api/v1/runs/${runId}`);
    if (run.status === "done" && run.result) return run.result as T;
    if (run.status === "failed") throw new ApiError(run.error ?? "That didn't work. Try again.", 422);
    if (Date.now() > deadline) throw new ApiError("This is taking longer than usual. Refresh in a minute to see the result.", 504);
  }
}
