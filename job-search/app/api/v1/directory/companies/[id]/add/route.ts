import { z } from "zod";
import { authed } from "@/lib/api";
import { addFromDirectory } from "@/server/modules/directory/directory.service";

export const POST = authed<{ id: string }>(async ({ user, params }) => addFromDirectory(user.id, z.uuid().parse(params.id)));
