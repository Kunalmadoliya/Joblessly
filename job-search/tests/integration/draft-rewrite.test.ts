import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

type Draft = { subject: string; body: string; used_facts: string[]; skipped_because_missing: string[] };
const ai = vi.hoisted(() => ({ asked: [] as string[], reply: null as unknown as Draft }));
vi.mock("@/server/integrations/openai", async (orig) => ({
  ...(await orig<typeof import("@/server/integrations/openai")>()),
  aiEnabled: () => true,
  embed: async () => null,
  writeEmailDraft: async (_system: string, user: string) => {
    ai.asked.push(user);
    return ai.reply;
  },
}));
vi.mock("@/server/inngest/client", () => ({ inngest: { send: async () => undefined } }));

const FACT = "Won the 2026 Pune hackathon";
const body = (middle: string) => `Hello Sir/Ma'am,

I'm Aarav, a frontend developer from Pune. I am applying for a role in frontend engineering at Northwind.

${middle} I also built a billing dashboard in React that 40 shops now use every day. I'd like to help your team make your ordering software faster and easier to use.

Are you open to a short chat about frontend roles?

Thank you,
Aarav`;

describe.skipIf(!hasTestDb)("writing and rewriting a draft", async () => {
  const { db } = await import("@/lib/db");
  const { companies, emails, user, userMemories, userProfiles } = await import("@/lib/db/schema");
  const { composeDraft, requestDraft, saveDraft } = await import("@/server/modules/emails/outreach.service");
  const { addManualMemory } = await import("@/server/modules/memory/memory.service");

  const domain = `t-${randomUUID()}.test`;
  let userId: string, companyId: string;

  beforeEach(async () => {
    ai.asked = [];
    ai.reply = { subject: "Frontend developer for Northwind", body: body(`I won the 2026 Pune hackathon.`), used_facts: [FACT], skipped_because_missing: [] };
    userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Aarav Mehta", email: `${userId}@test.local` });
    await db.insert(userProfiles).values({ userId, resumeText: "Aarav Mehta. Frontend developer in Pune. Built a billing dashboard in React used by 40 shops.", headline: "Frontend developer", city: "Pune", targetRoles: "Frontend engineering", signature: "Aarav" });
    const [company] = await db.insert(companies).values({ name: "Northwind", domain, summary: "Northwind builds ordering software." }).onConflictDoUpdate({ target: companies.domain, set: { name: "Northwind" } }).returning({ id: companies.id });
    companyId = company.id;
  });
  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
    await db.delete(companies).where(eq(companies.domain, domain));
  });

  async function write(input: Partial<Parameters<typeof requestDraft>[1]> = {}) {
    const { runId } = await requestDraft(userId, { companyId, toAddress: "hr@northwind.test", ...input });
    const draft = await composeDraft(userId, runId);
    return { runId, draft: draft! };
  }
  const saved = () => db.select().from(emails).where(eq(emails.userId, userId));

  it("puts the user's own fact in the request and uses the full name once at each end", async () => {
    await addManualMemory(userId, FACT);
    const { runId, draft } = await write();
    await saveDraft(userId, runId, draft);
    expect(ai.asked[0]).toContain(FACT);
    expect(draft.missedFacts).toEqual([]);
    expect(draft.usedFacts).toContain(FACT);
    expect(draft.body).toContain("I'm Aarav Mehta,");
    expect(draft.body.trim().endsWith("Aarav Mehta")).toBe(true);
    expect(draft.body.match(/Aarav/g)).toHaveLength(2);
  });

  it("says which fact AI left out", async () => {
    await addManualMemory(userId, FACT);
    ai.reply = { ...ai.reply, body: body("I have worked on large React apps."), used_facts: [] };
    const { draft } = await write().catch(() => ({ draft: null }));
    // A draft without it is sent back to AI; if it is still accepted in the end, the user is told.
    expect(ai.asked.length).toBeGreaterThan(1);
    if (draft) expect(draft.missedFacts).toEqual([FACT]);
  });

  it("changes the same saved email when asked to rewrite it, and takes out an unticked fact", async () => {
    await addManualMemory(userId, FACT);
    const first = await write();
    await saveDraft(userId, first.runId, first.draft);
    const [email] = await saved();

    ai.reply = { ...ai.reply, body: body("I have shipped React apps for three years."), used_facts: [] };
    const second = await write({ emailId: email.id, factIds: [], currentBody: email.body, instructions: "Mention React more" });
    await saveDraft(userId, second.runId, second.draft);
    expect(ai.asked.at(-1)).toMatch(/Take these facts out: .*2026 Pune hackathon/);

    const rows = await saved();
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(email.id);
    expect(rows[0].body).not.toContain("hackathon");
    expect(rows[0].usedFacts).not.toContain(FACT);
  });

  it("leaves an email alone when it was sent while AI was writing", async () => {
    const first = await write();
    await saveDraft(userId, first.runId, first.draft);
    const [email] = await saved();
    const second = await write({ emailId: email.id, currentBody: email.body, adjust: "warmer" }).catch((e: Error) => e);
    if (second instanceof Error) throw second;
    await db.update(emails).set({ status: "sent", sentAt: new Date() }).where(eq(emails.id, email.id));
    await saveDraft(userId, second.runId, { ...second.draft, body: "changed" });
    expect((await saved()).map((e) => e.body)).toEqual([email.body]);
    await expect(requestDraft(userId, { companyId, emailId: email.id, toAddress: "hr@northwind.test" })).rejects.toMatchObject({ status: 409 });
  });

  it("won't rewrite someone else's email or use someone else's fact", async () => {
    const first = await write();
    await saveDraft(userId, first.runId, first.draft);
    const [email] = await saved();
    const other = `t_${randomUUID()}`;
    await db.insert(user).values({ id: other, name: "Other", email: `${other}@test.local` });
    await db.insert(userProfiles).values({ userId: other, resumeText: "Something." });
    await expect(requestDraft(other, { companyId, emailId: email.id, toAddress: "hr@northwind.test" })).rejects.toMatchObject({ status: 404 });

    await addManualMemory(other, "Speaks fluent Japanese");
    const [theirs] = await db.select().from(userMemories).where(eq(userMemories.userId, other));
    await write({ factIds: [theirs.id] });
    expect(ai.asked.at(-1)).not.toContain("Japanese");
  });
});
