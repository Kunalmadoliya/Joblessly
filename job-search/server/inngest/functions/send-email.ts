import { failEmailSend, planSend, sendApprovedEmail } from "@/server/modules/emails/send.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, emailSendApproved, emailSendApprovedData } from "../events";

export const sendEmail = inngest.createFunction(
  {
    id: "send-email",
    triggers: [emailSendApproved],
    cancelOn: cancelOnAccountDeleted,
    retries: 2,
    concurrency: { key: "event.data.userId", limit: 1 },
    throttle: { limit: 20, period: "1m" },
    onFailure: async ({ event, error }) => {
      await failEmailSend(emailSendApprovedData.parse(event.data.event.data), error.message);
    },
  },
  async ({ event, step }) => {
    const sendAt = await step.run("plan", () => planSend(event.data));
    if (sendAt) await step.sleepUntil("wait-for-slot", new Date(sendAt));
    return step.run("send", () => sendApprovedEmail(event.data));
  },
);
