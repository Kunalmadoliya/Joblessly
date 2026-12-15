import { z } from "zod";
import { authed, HttpError } from "@/lib/api";
import { getCompanyForUser } from "@/lib/data";

export const GET = authed<{ id: string }>(async ({ user, params }) => {
  const id = z.uuid().parse(params.id);
  const detail = await getCompanyForUser(user.id, id);
  if (!detail) throw new HttpError(404, "That company isn't in your list.");
  return detail;
});
