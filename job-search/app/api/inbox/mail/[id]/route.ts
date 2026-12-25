import { authed } from "@/lib/api";
import { openMail } from "@/server/modules/inbox/mailbox.service";

export const GET = authed<{ id: string }>(async ({ user, params }) => openMail(user.id, params.id));
