import { randomUUID } from "node:crypto";
import { eq, like, sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { hasTestDb } from "./setup";

describe.skipIf(!hasTestDb)("the user's companies", async () => {
  const { db } = await import("@/lib/db");
  const { companies, contacts, pipelineEntries, user } = await import("@/lib/db/schema");
  const repo = await import("@/server/modules/companies/companies.repository");

  const tag = randomUUID().slice(0, 8);
  const addCompany = async (name: string, domain = `${name.toLowerCase().replace(/\W/g, "")}-${tag}.com`) => (await db.insert(companies).values({ name, domain }).returning())[0];
  const phone = (value: string, more = {}) => ({ kind: "phone" as const, value, source: "crawled" as const, confidence: 80, ...more });
  const shownPhones = async (userId: string, id: string) => (await repo.findCompanyDetailForUser(userId, id))!.contacts.filter((c) => c.kind === "phone").map((c) => c.value);

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
    await db.delete(companies).where(like(companies.domain, `%-${tag}.com`));
  });

  it("gives them a page at a time, newest first, with search and a count per stage", async () => {
    const userId = `t_${randomUUID()}`, other = `t_${randomUUID()}`;
    await db.insert(user).values([userId, other].map((id) => ({ id, name: "Test", email: `${id}@test.local` })));
    for (let i = 0; i < 19; i++) {
      const c = await addCompany(`Firm ${String(i).padStart(2, "0")}`);
      await db.insert(pipelineEntries).values({ userId, companyId: c.id, status: i < 3 ? "called" : "to_call", createdAt: new Date(Date.UTC(2026, 0, 1 + i)) });
    }
    const theirs = await addCompany("Not mine");
    await db.insert(pipelineEntries).values({ userId: other, companyId: theirs.id });

    const pages = await Promise.all([1, 2, 3].map((page) => repo.listMyCompanies(userId, { page })));
    expect(pages.map((p) => p.rows.length)).toEqual([8, 8, 3]);
    expect(pages[0].rows[0].name).toBe("Firm 18");
    expect(new Set(pages.flatMap((p) => p.rows.map((r) => r.id))).size).toBe(19);
    expect(pages[0]).toMatchObject({ pages: 3, total: 19, counts: { all: 19, called: 3, to_call: 16 } });

    expect(await repo.listMyCompanies(userId, { page: 99 })).toMatchObject({ page: 3 });
    expect((await repo.listMyCompanies(userId, { page: 1, status: "called" })).rows.map((r) => r.name)).toEqual(["Firm 02", "Firm 01", "Firm 00"]);
    expect(await repo.listMyCompanies(userId, { page: 1, q: "firm 1" })).toMatchObject({ total: 9 });
    expect(await repo.listMyCompanies(userId, { page: 1, q: "%" })).toMatchObject({ total: 0, page: 1, pages: 1, rows: [] });
  });

  it("shows a foreign number once, also when an older search saved it as Indian too", async () => {
    const userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.local` });
    const company = await addCompany("Harborline");
    await db.insert(contacts).values([phone("+914155552671", { confidence: 90 }), phone("+14155552671")].map((c) => ({ ...c, companyId: company.id })));
    expect(await shownPhones(userId, company.id)).toEqual(["+14155552671"]);
    expect((await repo.reachOf([company.id])).get(company.id)).toMatchObject({ phone: "+14155552671", phones: 1 });
  });

  it("marks the wrong copy as removed once the site's own number is saved", async () => {
    const company = await addCompany("Kestrel");
    await db.insert(contacts).values({ ...phone("+914155552672"), companyId: company.id });
    await repo.saveContacts(company.id, [phone("+14155552672")]);
    const rows = await db.select({ value: contacts.value, status: contacts.status }).from(contacts).where(eq(contacts.companyId, company.id));
    expect(Object.fromEntries(rows.map((r) => [r.value, r.status]))).toEqual({ "+914155552672": "removed", "+14155552672": "active" });
  });
});
