import { authed } from "@/lib/api";
import { teaser } from "@/server/modules/directory/directory.service";

export const GET = authed(async ({ user }) => teaser(user.id));
