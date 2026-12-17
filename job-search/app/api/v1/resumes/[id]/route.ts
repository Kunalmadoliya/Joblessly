import { authed } from "@/lib/api";
import { resumeIdParam } from "@/server/modules/resume/resume.schemas";
import { getResumeStatus } from "@/server/modules/resume/resume.service";

// Parse progress, and the filled-in profile once it's done.
export const GET = authed<{ id: string }>(async ({ user, params }) => getResumeStatus(user.id, resumeIdParam.parse(params.id)));
