import { authed, parseJson } from "@/lib/api";
import { resumeIdParam, uploadedInput } from "@/server/modules/resume/resume.schemas";
import { confirmUpload } from "@/server/modules/resume/resume.service";

// The browser finished uploading: verify the file and start parsing in the background.
export const POST = authed<{ id: string }>(async ({ user, params, req }) => {
  const { fileId } = await parseJson(req, uploadedInput);
  return confirmUpload(user.id, resumeIdParam.parse(params.id), fileId);
});
