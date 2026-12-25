import { authed } from "@/lib/api";
import { listMail } from "@/server/modules/inbox/mailbox.service";

export const GET = authed(async ({ user, req }) => {
  const params = new URL(req.url).searchParams;
  return listMail(user.id, { pageToken: params.get("page")?.slice(0, 200) || undefined, q: params.get("q")?.trim().slice(0, 200) || undefined });
});
