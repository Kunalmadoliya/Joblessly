import { authed } from "@/lib/api";
import { listJobs } from "@/lib/data";

export const GET = authed(async ({ user }) => listJobs(user.id));
