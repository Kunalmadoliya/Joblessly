import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { disconnectGmail } from "@/server/modules/gmail/gmail.service";

export const POST = authed(async ({ user, req }) => {
  const { deleteEmails } = await parseJson(req, z.object({ deleteEmails: z.boolean().default(false) }));
  return disconnectGmail(user.id, { deleteEmails });
});
