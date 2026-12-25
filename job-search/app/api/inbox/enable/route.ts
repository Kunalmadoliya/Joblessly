import { z } from "zod";
import { authed, HttpError, parseJson } from "@/lib/api";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { gmailAccess } from "@/server/modules/gmail/gmail.service";
import { inngest } from "@/server/inngest/client";
import { inboxSyncRequested } from "@/server/inngest/events";

export const POST = authed(async ({ user, req }) => {
  const { enabled } = await parseJson(req, z.object({ enabled: z.boolean() }));
  if (enabled && !(await gmailAccess(user.id)).canRead) throw new HttpError(412, "Allow inbox access first.", "gmail_not_connected");
  await db.insert(userProfiles).values({ userId: user.id, inboxSyncEnabled: enabled }).onConflictDoUpdate({ target: userProfiles.userId, set: { inboxSyncEnabled: enabled } });
  if (enabled) {
    await inngest.send(inboxSyncRequested.create({ userId: user.id }, { id: `inbox-${user.id}-first-${Date.now()}` })).catch((err) => console.error("inbox enable: first check not queued", err));
  }
  return { enabled };
});
