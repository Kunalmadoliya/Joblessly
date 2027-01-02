import { authed, parseJson } from "@/lib/api";
import { emailStyleInput } from "@/lib/email-style";
import { getWritingStyle, saveWritingStyle } from "@/server/modules/emails/style.service";

export const GET = authed(async ({ user }) => getWritingStyle(user.id));

export const PUT = authed(async ({ user, req }) => {
  await saveWritingStyle(user.id, await parseJson(req, emailStyleInput));
  return { ok: true };
});
