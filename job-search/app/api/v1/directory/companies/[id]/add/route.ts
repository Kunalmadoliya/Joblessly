import { z } from "zod";
import { authed } from "@/lib/api";
import { addFromDirectory } from "@/server/modules/directory/directory.service";

// Copy a directory company into the user's list: no search credit, capped per month.
export const POST = authed<{ id: string }>(async ({ user, params }) => addFromDirectory(user.id, z.uuid().parse(params.id)));
