import "server-only";
import { inngest } from "@/server/inngest/client";
import { accountDeleted } from "@/server/inngest/events";
import { disconnectGmail } from "@/server/modules/gmail/gmail.service";
import { purgeResumeFiles } from "@/server/modules/resume/resume.service";
import { deleteUserRow, userExists } from "./account.repository";

/**
 * Delete the user's account for good:
 * 1. revoke Google's access to their Gmail (needs their tokens, so it goes first);
 * 2. delete every row they own (one cascading delete);
 * 3. tell Inngest, which stops their running jobs and deletes their stored files.
 */
export async function deleteAccount(userId: string) {
  await disconnectGmail(userId).catch(() => undefined);
  await deleteUserRow(userId);
  try {
    await inngest.send(accountDeleted.create({ userId }, { id: `account-deleted-${userId}` }));
  } catch (err) {
    // The account is already gone; only its stored files are left. Log the id so they can be removed by hand.
    console.error(`account-deleted event failed for user ${userId}; resume files under /resumes/${userId}/ need removing`, err);
  }
  return { deleted: true };
}

/** Background part of deleting an account. Does nothing if the user still exists. */
export async function purgeDeletedAccount(userId: string) {
  if (await userExists(userId)) return { purged: false };
  await purgeResumeFiles(userId);
  return { purged: true };
}
