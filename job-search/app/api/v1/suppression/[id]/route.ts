import { z } from "zod";
import { authed } from "@/lib/api";
import { removeSuppressed } from "@/server/modules/replies/replies.service";

// Take an address off the list, so it can be emailed again.
export const DELETE = authed<{ id: string }>(async ({ user, params }) => removeSuppressed(user.id, z.uuid().parse(params.id)));
