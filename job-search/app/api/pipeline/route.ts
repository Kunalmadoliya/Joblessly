import { authed } from "@/lib/api";
import { listPipeline } from "@/server/modules/pipeline/pipeline.service";

export const GET = authed(async ({ user }) => listPipeline(user.id));
