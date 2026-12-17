import { syncInbox } from "@/server/modules/inbox/inbox-sync.service";
import { inngest } from "../client";
import { cancelOnAccountDeleted, inboxSyncRequested } from "../events";

export const inboxSync = inngest.createFunction(
  {
    id: "inbox-sync",
    triggers: [inboxSyncRequested],
    cancelOn: cancelOnAccountDeleted,
    retries: 2,
    // Never two syncs of the same inbox at once.
    concurrency: [{ key: "event.data.userId", limit: 1 }, { limit: 2 }],
  },
  async ({ event, step }) => {
    await step.run("sync", () => syncInbox(event.data.userId));
  },
);
