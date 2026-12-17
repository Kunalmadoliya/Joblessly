import { finishImport, importChunk, startImport, type ImportReport } from "@/server/modules/import/import.service";
import { failRun } from "@/server/modules/runs/runs.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, importRequested, runEventData } from "../events";

export const importSheet = inngest.createFunction(
  {
    id: "import-sheet",
    triggers: [importRequested],
    cancelOn: cancelOnAccountDeleted,
    retries: 3,
    // One import at a time per user, so two uploads don't race for the same credits.
    concurrency: { key: "event.data.userId", limit: 1 },
    onFailure: async ({ event }) => {
      const { userId, runId } = runEventData.parse(event.data.event.data);
      await failRun(userId, runId, "The import stopped partway. Rows already added are on your board; upload the file again to finish. Nothing is added twice.");
    },
  },
  async ({ event, step }) => {
    const { userId, runId } = event.data;
    const chunks = await step.run("start", () => startImport(userId, runId));
    // One step per chunk of rows: a failure retries only that chunk, and finished chunks aren't run again.
    const parts: ImportReport[] = [];
    for (let i = 0; i < chunks; i++) parts.push(await step.run(`rows-${i}`, () => importChunk(userId, runId, i)));
    return step.run("finish", () => finishImport(userId, runId, parts));
  },
);
