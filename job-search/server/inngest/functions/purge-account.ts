import { purgeDeletedAccount } from "@/server/modules/account/account.service";
import { inngest } from "../client";
import { accountDeleted } from "../events";

export const purgeAccount = inngest.createFunction(
  { id: "purge-account", triggers: [accountDeleted], retries: 5 },
  async ({ event, step }) => step.run("delete-stored-files", () => purgeDeletedAccount(event.data.userId)),
);
