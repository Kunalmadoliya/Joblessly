import { z } from "zod";
import { authed } from "@/lib/api";
import { removeSuppressed } from "@/server/modules/replies/replies.service";

export const DELETE = authed<{ id: string }>(async ({ user, params }) => removeSuppressed(user.id, z.uuid().parse(params.id)));
