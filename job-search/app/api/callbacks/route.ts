import { authed } from "@/lib/api";
import { listCallbacks } from "@/lib/callbacks";

export const GET = authed(async ({ user }) => listCallbacks(user.id));
