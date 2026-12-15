import { z } from "zod";
import { authed } from "@/lib/api";
import { listInbox } from "@/lib/data";

const filter = z.enum(["replies", "review", "alerts", "archived", "all"]).catch("replies");

export const GET = authed(async ({ user, req }) => {
  const f = filter.parse(new URL(req.url).searchParams.get("filter"));
  return listInbox(user.id, f);
});
