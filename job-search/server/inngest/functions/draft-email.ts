import { NonRetriableError } from "inngest";
import { isPermanentAiError } from "@/server/integrations/openai";
import { composeDraft, DraftRejected, failDraftRun, saveDraft } from "@/server/modules/emails/outreach.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, draftRequested, runEventData } from "../events";

export const draftEmail = inngest.createFunction(
  {
    id: "draft-email",
    triggers: [draftRequested],
    cancelOn: cancelOnAccountDeleted,
    // The user is watching a spinner: retry once for a brief outage, then fail fast.
    retries: 1,
    concurrency: { key: "event.data.userId", limit: 2 },
    onFailure: async ({ event }) => {
      const { userId, runId } = runEventData.parse(event.data.event.data);
      await failDraftRun(userId, runId, "AI couldn't write the draft right now. Try again in a minute.");
    },
  },
  async ({ event, step }) => {
    const { userId, runId } = event.data;
    // Two steps: if saving fails and retries, the AI isn't called (or paid for) again.
    const draft = await step.run("compose", async () => {
      try {
        return await composeDraft(userId, runId);
      } catch (err) {
        if (isPermanentAiError(err)) throw new NonRetriableError("OpenAI refused the request.", { cause: err });
        // Two tries already failed the checks; a third rarely helps, and each costs money.
        if (err instanceof DraftRejected) throw new NonRetriableError(err.message, { cause: err });
        throw err;
      }
    });
    if (!draft) return;
    await step.run("save", () => saveDraft(userId, runId, draft));
  },
);
