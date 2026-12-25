import { authed, parseJson } from "@/lib/api";
import { mailSendInput } from "@/lib/validators";
import { sendNewMail } from "@/server/modules/inbox/mailbox.service";

export const POST = authed(async ({ user, req }) => sendNewMail(user.id, user.name, await parseJson(req, mailSendInput)));
