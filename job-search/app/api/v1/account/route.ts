import { z } from "zod";
import { authed, parseJson } from "@/lib/api";
import { deleteAccount } from "@/server/modules/account/account.service";

const confirmDelete = z.object({
  confirm: z.literal("DELETE", { message: 'Type DELETE to confirm.' }),
});

/** DELETE /api/v1/account  body: { "confirm": "DELETE" }. Deletes the signed-in user's account and data. */
export const DELETE = authed(async ({ user, req }) => {
  await parseJson(req, confirmDelete);
  return deleteAccount(user.id);
});
