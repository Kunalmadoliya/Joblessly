import { authed, HttpError } from "@/lib/api";
import { gmailAccess } from "@/server/modules/gmail/gmail.service";
import { inngest } from "@/server/inngest/client";
import { inboxSyncRequested } from "@/server/inngest/events";
import { rateLimit } from "@/server/cache/rate-limit";

export const POST = authed(async ({ user }) => {
  const access = await gmailAccess(user.id);
  if (!access.canRead) throw new HttpError(412, "Allow inbox access first.", "gmail_not_connected");
  await rateLimit(`sync:${user.id}`, 6, 3600, "manual syncs an hour");
  await inngest.send(inboxSyncRequested.create({ userId: user.id }, { id: `inbox-${user.id}-manual-${Date.now()}` }));
  return { queued: true };
});
