import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { authed, HttpError, parseJson } from "@/lib/api";
import { spend } from "@/lib/billing/spend";
import { db } from "@/lib/db";
import { emails } from "@/lib/db/schema";
import { gmailAccess } from "@/lib/mail/gmail";
import { inngest } from "@/server/inngest/client";
import { emailSendApproved } from "@/server/inngest/events";
import { sendInput } from "@/lib/validators";

export const POST = authed<{ id: string }>(async ({ user, params, req }) => {
  const id = z.uuid().parse(params.id);
  const input = await parseJson(req, sendInput);
  const email = await db.query.emails.findFirst({ where: and(eq(emails.id, id), eq(emails.userId, user.id)) });
  if (!email) throw new HttpError(404, "That draft doesn't exist.");
  if (email.status === "sent" || email.status === "sending") throw new HttpError(409, "This email was already sent.");

  const access = await gmailAccess(user.id);
  if (!access.canSend) throw new HttpError(412, "Connect Gmail before sending.", "gmail_not_connected");

  const periodKey = await spend(user.id, "email");

  await db.update(emails).set({ toAddress: input.toAddress, subject: input.subject, body: input.body, status: "sending", error: null }).where(eq(emails.id, id));
  await inngest.send(emailSendApproved.create({ emailId: id, userId: user.id, periodKey }, { id: `send-${id}-${Date.now()}` }));
  return { queued: true };
});
