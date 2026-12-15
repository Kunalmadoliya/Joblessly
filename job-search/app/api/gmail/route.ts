import { eq } from "drizzle-orm";
import { authed } from "@/lib/api";
import { db } from "@/lib/db";
import { userProfiles } from "@/lib/db/schema";
import { features } from "@/lib/env";
import { gmailAccess } from "@/lib/mail/gmail";

export const GET = authed(async ({ user }) => {
  const [access, profile] = await Promise.all([gmailAccess(user.id), db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, user.id) })]);
  return {
    googleConfigured: features.google(),
    canSend: access.canSend,
    canRead: access.canRead,
    inboxSyncEnabled: profile?.inboxSyncEnabled ?? false,
    lastSyncedAt: profile?.inboxLastSyncedAt?.toISOString() ?? null,
  };
});
