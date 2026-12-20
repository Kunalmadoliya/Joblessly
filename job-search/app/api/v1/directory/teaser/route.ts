import { authed } from "@/lib/api";
import { teaser } from "@/server/modules/directory/directory.service";

// Free and Student: real directory matches for the profile, masked on the server.
export const GET = authed(async ({ user }) => teaser(user.id));
