import { authed } from "@/lib/api";
import { listSuppressed } from "@/server/modules/replies/replies.service";

export const GET = authed(async ({ user }) => ({ items: await listSuppressed(user.id) }));
