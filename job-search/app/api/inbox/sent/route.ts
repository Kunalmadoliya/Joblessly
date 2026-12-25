import { authed } from "@/lib/api";
import { listSent } from "@/server/modules/inbox/inbox.repository";

export const GET = authed(async ({ user }) => listSent(user.id));
