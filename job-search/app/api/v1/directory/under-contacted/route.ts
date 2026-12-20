import { authed } from "@/lib/api";
import { underContacted } from "@/server/modules/directory/directory.service";

// Pro and Power: good fits that few people emailed in the last 30 days.
export const GET = authed(async ({ user }) => underContacted(user.id));
