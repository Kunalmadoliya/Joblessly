import { authed } from "@/lib/api";
import { listCallbacks } from "@/server/modules/callbacks/callbacks.service";

export const GET = authed(async ({ user }) => listCallbacks(user.id));
