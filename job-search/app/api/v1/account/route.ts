import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { deleteAccount } from "@/server/modules/account/account.service";

const confirmDelete = z.object({
  confirm: z.literal("DELETE", { message: 'Type DELETE to confirm.' }),
});

export const DELETE = authed(async ({ user, req }) => {
  await parseJson(req, confirmDelete);
  return deleteAccount(user.id);
});
