import { authed } from "@/lib/api";
import { requestImport } from "@/server/modules/import/import.service";

/** POST /api/v1/imports  multipart field "file". Returns { runId }; poll /api/v1/runs/:id for the report. */
export const POST = authed(async ({ user, req }) => {
  const form = await req.formData().catch(() => null);
  return requestImport(user.id, form?.get("file"));
});
