import { NonRetriableError } from "inngest";
import { isPermanentAiError } from "@/server/integrations/openai";
import { runWebSearch, saveWebSearch } from "@/server/modules/companies/companies.service";
import { failRun } from "@/server/modules/runs/runs.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, runEventData, webSearchRequested } from "../events";

export const webContactSearch = inngest.createFunction(
  {
    id: "web-contact-search",
    triggers: [webSearchRequested],
    cancelOn: cancelOnAccountDeleted,
    // The user is watching a spinner: retry once for a brief outage, then fail fast.
    retries: 1,
    concurrency: { key: "event.data.userId", limit: 2 },
    onFailure: async ({ event }) => {
      const { userId, runId } = runEventData.parse(event.data.event.data);
      await failRun(userId, runId, "The web search didn't work this time. Try again in a minute.");
    },
  },
  async ({ event, step }) => {
    const { userId, runId } = event.data;
    const found = await step.run("search", async () => {
      try {
        return await runWebSearch(userId, runId);
      } catch (err) {
        if (isPermanentAiError(err)) throw new NonRetriableError("OpenAI refused the request.", { cause: err });
        throw err;
      }
    });
    if (!found) return;
    await step.run("save", () => saveWebSearch(userId, runId, found));
  },
);
