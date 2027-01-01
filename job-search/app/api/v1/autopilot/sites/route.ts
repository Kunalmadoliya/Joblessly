import { z } from "zod";
import { authed } from "@/lib/api";
import { rateLimit } from "@/server/cache/rate-limit";
import { addJobSite, listJobSites, removeJobSite } from "@/server/modules/autopilot/job-sites.service";

export const maxDuration = 60;

const addInput = z.object({ site: z.string().trim().min(1, "Type the site’s address, like jobaaj.com.").max(200) });
const removeInput = z.object({ domain: z.string().trim().toLowerCase().min(3).max(200) });

export const GET = authed(({ user }) => listJobSites(user.id));

export const POST = authed(async ({ user, req }) => {
  const { site } = addInput.parse(await req.json());
  await rateLimit(`job-site:${user.id}`, 30, 3600, "new job sites an hour");
  return addJobSite(user.id, site);
});

export const DELETE = authed(async ({ user, req }) => removeJobSite(user.id, removeInput.parse(await req.json()).domain));
