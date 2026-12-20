import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { requestTakedown } from "@/server/modules/directory/directory.service";

const body = z.object({ domain: z.string().trim().min(3).max(200), reason: z.string().trim().max(500).default("") });

// A company asks to leave the directory. Honoured at once for a verified address at the domain.
export const POST = authed(async ({ user, req }) => {
  const { domain, reason } = await parseJson(req, body);
  return requestTakedown(user.id, domain, reason);
});
