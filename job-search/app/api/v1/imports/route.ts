import { authed } from "@/lib/api";
import { requestImport } from "@/server/modules/import/import.service";

export const POST = authed(async ({ user, req }) => {
  const form = await req.formData().catch(() => null);
  return requestImport(user.id, form?.get("file"));
});
