import "server-only";
import { HttpError } from "@/lib/api";
import { findEmailDetail, listEmails, updateUnsent } from "./emails.repository";

// Reading and editing the user's own emails. Sending lives in outreach.service.

export type EmailListRow = Awaited<ReturnType<typeof listEmails>>[number];
export type EmailDetail = NonNullable<Awaited<ReturnType<typeof findEmailDetail>>>;

export const getEmails = (userId: string) => listEmails(userId);

export async function getEmail(userId: string, id: string) {
  const email = await findEmailDetail(userId, id);
  if (!email) throw new HttpError(404, "That email doesn't exist.");
  return email;
}

/** Save a draft (or a failed email) without sending it. */
export async function saveEmail(userId: string, id: string, content: { toAddress: string; subject: string; body: string }) {
  await getEmail(userId, id);
  if (!(await updateUnsent(userId, id, content))) throw new HttpError(409, "This email was already sent, so it can't be edited.");
  return getEmail(userId, id);
}
