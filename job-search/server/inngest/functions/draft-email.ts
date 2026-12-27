import {NonRetriableError} from "inngest";
import {isPermanentAiError} from "@/server/integrations/openai";
import {
  composeDraft,
  DraftRejected,
  failDraftRun,
  saveDraft,
} from "@/server/modules/emails/outreach.service";
import {inngest} from "../client";
import {cancelOnAccountDeleted, draftRequested, runEventData} from "../events";

export const draftEmail = inngest.createFunction(
  {
    id: "draft-email",
    triggers: [draftRequested],
    cancelOn: cancelOnAccountDeleted,
    retries: 1,
    concurrency: {key: "event.data.userId", limit: 2},
    onFailure: async ({event, error}) => {
      const {userId, runId} = runEventData.parse(event.data.event.data);
      const reason = error?.message ?? "";
      const message = reason.startsWith("The AI draft kept breaking")
        ? `${reason.slice(0, 400)} Edit your profile headline or add a note, then try again.`
        : `AI couldn't write the draft right now. Try again in a minute.${reason ? ` (${reason.slice(0, 160)})` : ""}`;
      await failDraftRun(userId, runId, message);
    },
  },
  async ({event, step}) => {
    const {userId, runId} = event.data;
    const draft = await step.run("compose", async () => {
      try {
        return await composeDraft(userId, runId);
      } catch (err) {
        if (isPermanentAiError(err))
          throw new NonRetriableError("OpenAI refused the request.", {
            cause: err,
          });
        if (err instanceof DraftRejected)
          throw new NonRetriableError(err.message, {cause: err});
        throw err;
      }
    });
    if (!draft) return;
    await step.run("save", () => saveDraft(userId, runId, draft));
  },
);
