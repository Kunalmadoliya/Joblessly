import { authed } from "@/lib/api";
import { autopilotJobsView } from "@/lib/validators";
import { listJobs } from "@/server/modules/autopilot/autopilot.service";

export const GET = authed(async ({ user, req }) => ({
  items: await listJobs(user.id, autopilotJobsView.parse(new URL(req.url).searchParams.get("view") ?? undefined)),
}));
