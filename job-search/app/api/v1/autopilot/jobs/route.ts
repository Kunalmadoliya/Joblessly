import { authed } from "@/lib/api";
import { autopilotJobsView } from "@/lib/validators";
import { listJobs } from "@/server/modules/autopilot/autopilot.service";

// ?view=review (drafted, waiting for "mail it?"), working, done or all.
export const GET = authed(async ({ user, req }) => ({
  items: await listJobs(user.id, autopilotJobsView.parse(new URL(req.url).searchParams.get("view") ?? undefined)),
}));
