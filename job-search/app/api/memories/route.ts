import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { listMemories, remember } from "@/lib/memory";

export const GET = authed(async ({ user }) => listMemories(user.id));

export const POST = authed(async ({ user, req }) => {
  const { content } = await parseJson(req, z.object({ content: z.string().trim().min(4, "Write at least a few words.").max(400) }));
  await remember(user.id, [{ content, source: "manual" }]);
  return { ok: true };
});
