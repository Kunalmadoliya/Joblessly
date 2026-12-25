import { authed, parseJson } from "@/lib/api";
import { mailReplyInput } from "@/lib/validators";
import { replyToMail } from "@/server/modules/inbox/mailbox.service";

export const POST = authed<{ id: string }>(async ({ user, params, req }) => {
  const { body } = await parseJson(req, mailReplyInput);
  return replyToMail(user.id, user.name, params.id, body);
});
