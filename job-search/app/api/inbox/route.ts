import { z } from "zod";
import { authed } from "@/lib/api";
import { listInbox } from "@/server/modules/inbox/inbox.repository";

const filter = z.enum(["replies", "alerts"]).catch("replies");

export const GET = authed(async ({ user, req }) => {
  const f = filter.parse(new URL(req.url).searchParams.get("filter"));
  return listInbox(user.id, f);
});
