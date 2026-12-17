import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { addManualMemory, listMemories } from "@/server/modules/memory/memory.service";

export const GET = authed(async ({ user }) => listMemories(user.id));

export const POST = authed(async ({ user, req }) => {
  const { content } = await parseJson(req, z.object({ content: z.string().trim().min(4, "Write at least a few words.").max(400) }));
  await addManualMemory(user.id, content);
  return { ok: true };
});
