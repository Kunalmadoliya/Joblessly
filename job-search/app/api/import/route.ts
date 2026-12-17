import { authed, HttpError } from "@/lib/api";
import { importSheet, MAX_BYTES } from "@/lib/importer";
import { usage } from "@/server/modules/billing/billing.service";
import { rateLimit } from "@/lib/ratelimit";

export const POST = authed(async ({ user, req }) => {
  await rateLimit(`import:${user.id}`, 10, 3600, "imports an hour");
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "Choose an .xlsx or .csv file.");
  if (!/\.(xlsx|csv)$/i.test(file.name)) throw new HttpError(400, "Only .xlsx and .csv files can be imported.");
  if (file.size > MAX_BYTES) throw new HttpError(413, "The file is over 2 MB. Split it into smaller files.");
  try {
    const u = await usage(user.id);
    return await importSheet(user.id, file, u.importRows);
  } catch (err) {
    if (err instanceof HttpError) throw err;
    throw new HttpError(400, err instanceof Error ? err.message : "Couldn't read that file.");
  }
});
