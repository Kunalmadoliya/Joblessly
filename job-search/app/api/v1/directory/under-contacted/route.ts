import { authed } from "@/lib/api";
import { underContacted } from "@/server/modules/directory/directory.service";

export const GET = authed(async ({ user }) => underContacted(user.id));
