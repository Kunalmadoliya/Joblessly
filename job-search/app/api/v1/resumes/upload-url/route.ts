import { authed, parseJson } from "@/lib/api";
import { uploadRequestInput } from "@/server/modules/resume/resume.schemas";
import { requestUpload } from "@/server/modules/resume/resume.service";

// Start a resume upload: returns a one-time ImageKit signature for the browser.
export const POST = authed(async ({ user, req }) => requestUpload(user.id, await parseJson(req, uploadRequestInput)));
