import { authed } from "@/lib/api";
import { trending } from "@/server/modules/directory/directory.service";

// Pro and Power: companies at least 3 users added in the last 30 days. Never who.
export const GET = authed(async ({ user }) => trending(user.id));
