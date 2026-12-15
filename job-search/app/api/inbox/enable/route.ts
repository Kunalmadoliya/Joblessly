import { z } from "zod";
import { authed, HttpError, parseJson } from "@/lib/api";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { gmailAccess } from "@/lib/mail/gmail";
import { inboxQueue } from "@/lib/queue";

export const POST = authed(async ({ user, req }) => {
  const { enabled } = await parseJson(req, z.object({ enabled: z.boolean() }));
  if (enabled && !(await gmailAccess(user.id)).canRead) throw new HttpError(412, "Allow inbox access first.", "gmail_not_connected");
  await db.insert(userProfiles).values({ userId: user.id, inboxSyncEnabled: enabled }).onConflictDoUpdate({ target: userProfiles.userId, set: { inboxSyncEnabled: enabled } });
  if (enabled) await inboxQueue().add("sync", { userId: user.id }, { jobId: `inbox-${user.id}-first-${Date.now()}` });
  return { enabled };
});
