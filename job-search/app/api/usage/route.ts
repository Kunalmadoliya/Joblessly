import { authed } from "@/lib/api";
import { usage } from "@/server/modules/billing/billing.service";

export const GET = authed(async ({ user }) => usage(user.id));
