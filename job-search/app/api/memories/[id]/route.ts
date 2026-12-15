import { z } from "zod";
import { authed } from "@/lib/api";
import { deleteMemory } from "@/lib/memory";

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await deleteMemory(user.id, z.uuid().parse(params.id));
  return { ok: true };
});
