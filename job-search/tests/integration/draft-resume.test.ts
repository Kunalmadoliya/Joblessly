import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

vi.mock("@/server/integrations/openai", async (orig) => ({ ...(await orig<typeof import("@/server/integrations/openai")>()), aiEnabled: () => true }));
vi.mock("@/server/inngest/client", () => ({ inngest: { send: async () => undefined } }));

describe.skipIf(!hasTestDb)("drafts need a resume", async () => {
  const { db } = await import("@/lib/db");
  const { companies, usageCounters, user, userProfiles } = await import("@/lib/db/schema");
  const { requestDraft } = await import("@/server/modules/emails/outreach.service");

  const domain = `t-${randomUUID()}.test`;
  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
    await db.delete(companies).where(eq(companies.domain, domain));
  });

  it("asks for the resume before it takes a credit, and writes once there is one", async () => {
    const userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.local` });
    const [company] = await db.insert(companies).values({ name: "Northwind", domain }).returning({ id: companies.id });
    const input = { companyId: company.id, toAddress: "hr@northwind.test" };

    await expect(requestDraft(userId, input)).rejects.toMatchObject({ status: 412, code: "resume_needed" });
    expect(await db.select().from(usageCounters).where(eq(usageCounters.userId, userId))).toEqual([]);

    await db.insert(userProfiles).values({ userId, resumeText: "Built a billing dashboard used by 40 shops." });
    expect((await requestDraft(userId, input)).runId).toBeTruthy();
  });
});
