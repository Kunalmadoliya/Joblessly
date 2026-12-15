import { authed } from "@/lib/api";
import { recentEvents } from "@/lib/queue/events";

export const GET = authed(async ({ user }) => recentEvents(user.id));
