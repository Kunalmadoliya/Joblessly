import { runFollowUp } from "@/server/modules/replies/replies.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, followUpScheduled } from "../events";

export const followUp = inngest.createFunction(
  { id: "follow-up", triggers: [followUpScheduled], cancelOn: cancelOnAccountDeleted, retries: 3 },
  async ({ event, step }) => {
    await step.sleepUntil("wait-until-due", new Date(event.data.dueAt));
    // Every skip condition (a reply, a bounce, an opt-out, a decision) is checked when it's due.
    return step.run("send-follow-up", () => runFollowUp(event.data.userId, event.data.followUpId));
  },
);
