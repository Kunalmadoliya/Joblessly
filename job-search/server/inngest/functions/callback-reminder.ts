import { notifyCallbackDue } from "@/server/modules/callbacks/callbacks.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, callbackScheduled } from "../events";

export const callbackReminder = inngest.createFunction(
  { id: "callback-reminder", triggers: [callbackScheduled], cancelOn: cancelOnAccountDeleted, retries: 3 },
  async ({ event, step }) => {
    await step.sleepUntil("wait-until-due", new Date(event.data.dueAt));
    // A snooze sends a new event with a later time; this run then finds the
    // call-back not yet due and does nothing.
    await step.run("notify", () => notifyCallbackDue(event.data.userId, event.data.callbackId));
  },
);
