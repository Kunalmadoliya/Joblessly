import { authed } from "@/lib/api";
import { recentEvents } from "@/server/realtime/publish";

export const GET = authed(async ({ user }) => recentEvents(user.id));
