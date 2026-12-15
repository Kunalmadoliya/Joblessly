import { authed } from "@/lib/api";
import { usage } from "@/lib/billing/quota";

export const GET = authed(async ({ user }) => usage(user.id));
