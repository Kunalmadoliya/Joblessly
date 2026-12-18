import { authed } from "@/lib/api";
import { getEmails } from "@/server/modules/emails/emails.service";

export const GET = authed(async ({ user }) => getEmails(user.id));
