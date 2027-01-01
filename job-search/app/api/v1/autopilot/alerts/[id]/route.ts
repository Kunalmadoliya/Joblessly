import { z } from "zod";
import { authed, HttpError } from "@/lib/api";
import { GmailApiError } from "@/server/integrations/gmail-api";
import { openAlert } from "@/server/modules/autopilot/autopilot.service";
import { GmailNotConnected } from "@/server/modules/gmail/gmail.service";

export const maxDuration = 60;

const messageId = z.string().regex(/^[a-zA-Z0-9]{8,40}$/, "That email isn't in your Gmail.");

export const POST = authed<{ id: string }>(async ({ user, params }) => {
  try {
    return await openAlert(user.id, messageId.parse(params.id));
  } catch (err) {
    if (err instanceof GmailNotConnected) throw new HttpError(412, err.message, "gmail_not_connected");
    if (err instanceof GmailApiError && err.status === 404) throw new HttpError(404, "That email isn't in your Gmail any more.");
    if (err instanceof GmailApiError) {
      console.error("job alert", err);
      throw new HttpError(502, "Gmail didn't answer. Try again in a minute.", "gmail_error");
    }
    throw err;
  }
});
