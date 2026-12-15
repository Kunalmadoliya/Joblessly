import { and, eq } from "drizzle-orm";
import { aiEnabled, draftColdEmail } from "@/lib/ai";
import { authed, HttpError, parseJson } from "@/lib/api";
import { db } from "@/lib/db";
import { companies, emails, userProfiles } from "@/lib/db/schema";
import { refund } from "@/lib/billing/quota";
import { spend } from "@/lib/billing/spend";
import { recall, remember } from "@/lib/memory";
import { rateLimit } from "@/lib/ratelimit";
import { draftInput } from "@/lib/validators";

export const POST = authed(async ({ user, req }) => {
  const input = await parseJson(req, draftInput);
  if (!aiEnabled()) throw new HttpError(503, "AI drafting is off: add OPENAI_API_KEY to the server's environment.", "ai_disabled");
  await rateLimit(`draft:${user.id}`, 60, 86_400, "AI drafts a day");

  const company = await db.query.companies.findFirst({ where: eq(companies.id, input.companyId) });
  if (!company) throw new HttpError(404, "That company isn't in your list.");
  const profile = await db.query.userProfiles.findFirst({ where: eq(userProfiles.userId, user.id) });

  const credit = await spend(user.id, "ai");
  const memories = await recall(user.id, [company.name, company.summary ?? "", company.hiringRoles.join(", "), input.instructions ?? ""].join("\n")).catch(() => []);
  const draft = await draftColdEmail({
    senderName: user.name,
    headline: profile?.headline ?? "",
    resumeText: profile?.resumeText ?? "",
    targetRoles: profile?.targetRoles ?? "",
    signature: profile?.signature ?? "",
    company: { name: company.name, summary: company.summary, hiringRoles: company.hiringRoles },
    toAddress: input.toAddress,
    instructions: input.instructions,
    memories,
  }).catch(async (err) => {
    await refund(user.id, credit);
    throw err;
  });

  const existing = await db.query.emails.findFirst({
    where: and(eq(emails.userId, user.id), eq(emails.companyId, company.id), eq(emails.toAddress, input.toAddress), eq(emails.status, "draft")),
  });
  const [row] = existing
    ? await db.update(emails).set({ subject: draft.subject, body: draft.body }).where(eq(emails.id, existing.id)).returning()
    : await db.insert(emails).values({ userId: user.id, companyId: company.id, toAddress: input.toAddress, subject: draft.subject, body: draft.body }).returning();
  if (input.instructions && input.instructions.trim().length >= 8) await remember(user.id, [{ content: input.instructions.trim(), source: "note" }]).catch(() => undefined);
  return { id: row.id, ...draft, needsProfile: !profile?.resumeText, remembered: memories.length };
});
