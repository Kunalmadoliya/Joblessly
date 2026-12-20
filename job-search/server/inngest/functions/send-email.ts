import { failEmailSend, planSend, sendApprovedEmail } from "@/server/modules/emails/send.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, emailSendApproved, emailSendApprovedData } from "../events";

export const sendEmail = inngest.createFunction(
  {
    id: "send-email",
    triggers: [emailSendApproved],
    cancelOn: cancelOnAccountDeleted,
    retries: 2,
    // One send at a time per user, so Gmail sees a human pace.
    concurrency: { key: "event.data.userId", limit: 1 },
    // At most 20 sends a minute across the app.
    throttle: { limit: 20, period: "1m" },
    onFailure: async ({ event, error }) => {
      await failEmailSend(emailSendApprovedData.parse(event.data.event.data), error.message);
    },
  },
  async ({ event, step }) => {
    // Automated sends (follow-ups, Autopilot) wait for a paced slot outside quiet hours and
    // past any pause. A manual send goes now. Deferred, never dropped.
    const sendAt = await step.run("plan", () => planSend(event.data));
    if (sendAt) await step.sleepUntil("wait-for-slot", new Date(sendAt));
    return step.run("send", () => sendApprovedEmail(event.data));
  },
);
