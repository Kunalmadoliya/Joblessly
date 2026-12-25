import { authed } from "@/lib/api";
import { ensureForwarding, getForwarding } from "@/server/modules/inbound/inbound.service";

export const GET = authed(async ({ user }) => getForwarding(user.id));
export const POST = authed(async ({ user }) => ensureForwarding(user.id));
