import { authed } from "@/lib/api";
import { recommended } from "@/server/modules/directory/directory.service";

// Pro and Power: directory companies that fit the user's profile.
export const GET = authed(async ({ user }) => recommended(user.id));
