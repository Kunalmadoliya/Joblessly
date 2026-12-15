import { authed, HttpError } from "@/lib/api";
import { gmailAccess } from "@/lib/mail/gmail";
import { inboxQueue } from "@/lib/queue";
import { rateLimit } from "@/lib/ratelimit";

export const POST = authed(async ({ user }) => {
  const access = await gmailAccess(user.id);
  if (!access.canRead) throw new HttpError(412, "Allow inbox access first.", "gmail_not_connected");
  await rateLimit(`sync:${user.id}`, 6, 3600, "manual syncs an hour");
  await inboxQueue().add("sync", { userId: user.id }, { jobId: `inbox-${user.id}-manual-${Date.now()}` });
  return { queued: true };
});
