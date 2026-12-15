import { authed } from "@/lib/api";
import { listPipeline } from "@/lib/data";

export const GET = authed(async ({ user }) => listPipeline(user.id));
