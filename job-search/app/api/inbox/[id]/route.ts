import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { authed, HttpError, parseJson } from "@/lib/api";
import { db } from "@/lib/db";
import { inboxMessages } from "@/lib/db/schema";
import { learnFromCorrection } from "@/lib/mail/classify";
import { ensureEntry, moveEntry } from "@/lib/pipeline";
import { inboxCorrection } from "@/lib/validators";

const STATUS: Record<string, "selected" | "rejected" | "awaiting" | undefined> = {
  selected: "selected",
  rejected: "rejected",
  interview: "awaiting",
  assessment: "awaiting",
  info_request: "awaiting",
  auto_ack: "awaiting",
};

export const PATCH = authed<{ id: string }>(async ({ user, params, req }) => {
  const id = z.uuid().parse(params.id);
  const { category, outcome } = await parseJson(req, inboxCorrection);
  const msg = await db.query.inboxMessages.findFirst({ where: and(eq(inboxMessages.id, id), eq(inboxMessages.userId, user.id)) });
  if (!msg) throw new HttpError(404, "That email isn't in your sorted inbox.");

  const finalOutcome = category === "company_reply" ? (outcome ?? "other") : null;
  await db.update(inboxMessages).set({ category, outcome: finalOutcome, decidedBy: "user", needsReview: false, confidence: 1 }).where(eq(inboxMessages.id, id));
  await learnFromCorrection(user.id, { fromDomain: msg.fromDomain, from: msg.fromAddress, subject: msg.subject, snippet: msg.snippet }, category, finalOutcome);

  if (category === "company_reply" && msg.companyId && finalOutcome && STATUS[finalOutcome]) {
    const entryId = await ensureEntry(user.id, msg.companyId);
    await moveEntry(user.id, entryId, STATUS[finalOutcome]!, "you labelled their reply");
  }
  return { ok: true };
});
