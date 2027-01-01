import { authed, HttpError } from "@/lib/api";
import { rateLimit } from "@/server/cache/rate-limit";
import { GmailApiError } from "@/server/integrations/gmail-api";
import { gmailAccess } from "@/server/modules/gmail/gmail.service";
import { refileKnownSites } from "@/server/modules/autopilot/job-sites.service";
import { syncInbox } from "@/server/modules/inbox/inbox-sync.service";

export const maxDuration = 60;

export const POST = authed(async ({ user }) => {
  const access = await gmailAccess(user.id);
  if (!access.canRead) throw new HttpError(412, "Allow inbox access first.", "gmail_not_connected");
  await rateLimit(`sync:${user.id}`, 20, 3600, "inbox checks an hour");
  try {
    await refileKnownSites(user.id);
    return await syncInbox(user.id, { deadline: Date.now() + 40_000 });
  } catch (err) {
    if (err instanceof GmailApiError) {
      console.error("inbox check", err);
      throw new HttpError(502, "Gmail didn't answer. Try again in a minute.", "gmail_error");
    }
    throw err;
  }
});
