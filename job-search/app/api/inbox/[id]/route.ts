import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { authed, HttpError, parseJson } from "@/lib/api";
import { db } from "@/lib/db";
import { inboxMessages } from "@/lib/db/schema";
import { learnFromCorrection } from "@/server/modules/inbox/classify";
import { ensureEntry, moveEntry } from "@/server/modules/pipeline/pipeline.service";
import { statusForReply } from "@/server/modules/pipeline/transitions";
import { inboxCorrection } from "@/lib/validators";

export const PATCH = authed<{ id: string }>(async ({ user, params, req }) => {
  const id = z.uuid().parse(params.id);
  const { category, outcome } = await parseJson(req, inboxCorrection);
  const msg = await db.query.inboxMessages.findFirst({ where: and(eq(inboxMessages.id, id), eq(inboxMessages.userId, user.id)) });
  if (!msg) throw new HttpError(404, "That email isn't in your sorted inbox.");

  const finalOutcome = category === "company_reply" ? (outcome ?? "other") : null;
  await db.update(inboxMessages).set({ category, outcome: finalOutcome, decidedBy: "user", needsReview: false, confidence: 1 }).where(eq(inboxMessages.id, id));
  await learnFromCorrection(user.id, { fromDomain: msg.fromDomain, from: msg.fromAddress, subject: msg.subject, snippet: msg.snippet }, category, finalOutcome);

  // The user labelled this reply themselves, so their choice applies even from Selected.
  const target = category === "company_reply" && finalOutcome ? statusForReply(finalOutcome) : null;
  if (target && msg.companyId) {
    const entryId = await ensureEntry(user.id, msg.companyId);
    await moveEntry(user.id, entryId, target, "you labelled their reply");
  }
  return { ok: true };
});
