import { authed } from "@/lib/api";
import { resumeIdParam } from "@/server/modules/resume/resume.schemas";
import { confirmOverride } from "@/server/modules/resume/resume.service";

// The resume gate wasn't sure; the user says the file is their resume. Once per upload.
export const POST = authed<{ id: string }>(async ({ user, params }) => confirmOverride(user.id, resumeIdParam.parse(params.id)));
