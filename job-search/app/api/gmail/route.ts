import { authed } from "@/lib/api";
import { gmailStatus } from "@/server/modules/gmail/gmail.service";

export const GET = authed(async ({ user }) => gmailStatus(user.id));
