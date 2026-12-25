import "server-only";
import { inngest } from "@/server/inngest/client";
import { accountDeleted } from "@/server/inngest/events";
import { disconnectGmail } from "@/server/modules/gmail/gmail.service";
import { purgeResumeFiles } from "@/server/modules/resume/resume.service";
import { deleteUserRow, userExists } from "./account.repository";

export async function deleteAccount(userId: string) {
  await disconnectGmail(userId).catch(() => undefined);
  await deleteUserRow(userId);
  try {
    await inngest.send(accountDeleted.create({ userId }, { id: `account-deleted-${userId}` }));
  } catch (err) {
    console.error(`account-deleted event failed for user ${userId}; resume files under /resumes/${userId}/ need removing`, err);
  }
  return { deleted: true };
}

export async function purgeDeletedAccount(userId: string) {
  if (await userExists(userId)) return { purged: false };
  await purgeResumeFiles(userId);
  return { purged: true };
}
