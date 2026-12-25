import { authed } from "@/lib/api";
import { resumeIdParam } from "@/server/modules/resume/resume.schemas";
import { confirmOverride } from "@/server/modules/resume/resume.service";

export const POST = authed<{ id: string }>(async ({ user, params }) => confirmOverride(user.id, resumeIdParam.parse(params.id)));
