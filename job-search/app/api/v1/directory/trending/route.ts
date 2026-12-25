import { authed } from "@/lib/api";
import { trending } from "@/server/modules/directory/directory.service";

export const GET = authed(async ({ user }) => trending(user.id));
