import { authed } from "@/lib/api";
import { disconnectGmail } from "@/server/modules/gmail/gmail.service";

export const POST = authed(async ({ user }) => disconnectGmail(user.id));
