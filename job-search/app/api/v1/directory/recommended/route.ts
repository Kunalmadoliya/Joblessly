import { authed } from "@/lib/api";
import { recommended } from "@/server/modules/directory/directory.service";

export const GET = authed(async ({ user }) => recommended(user.id));
