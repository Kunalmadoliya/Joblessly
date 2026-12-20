import { authed } from "@/lib/api";
import { listSuppressed } from "@/server/modules/replies/replies.service";

// Addresses the user won't email again: opt-outs, "not hiring" replies and bounces.
export const GET = authed(async ({ user }) => ({ items: await listSuppressed(user.id) }));
