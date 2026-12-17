import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

// In-memory stand-ins for ImageKit, Gmail and Inngest, so these tests need only Postgres.
const store = vi.hoisted(() => ({
  files: new Map<string, { folder: string; createdAt: Date }>(),
  deletedFolders: [] as string[],
  sent: [] as { name: string; data: { userId: string } }[],
  gmailDisconnected: [] as string[],
}));
vi.mock("@/server/integrations/imagekit", () => ({
  imagekitEnabled: () => true,
  listFolder: async (folder: string) =>
    [...store.files].filter(([, f]) => f.folder === folder).map(([fileId, f]) => ({ fileId, createdAt: f.createdAt })),
  deleteFile: async (fileId: string) => {
    store.files.delete(fileId);
  },
  deleteFolder: async (folder: string) => {
    store.deletedFolders.push(folder);
    for (const [id, f] of store.files) if (f.folder === folder) store.files.delete(id);
  },
}));
vi.mock("@/server/inngest/client", () => ({
  inngest: {
    send: async (e: { name: string; data: { userId: string } }) => {
      store.sent.push(e);
      return { ids: [] };
    },
  },
}));
vi.mock("@/server/modules/gmail/gmail.service", () => ({
  disconnectGmail: async (userId: string) => {
    store.gmailDisconnected.push(userId);
    return { disconnected: true };
  },
}));

describe.skipIf(!hasTestDb)("resume storage cleanup and account deletion", async () => {
  const { db } = await import("@/lib/db");
  const { callbacks, companies, pipelineEntries, resumes, user } = await import("@/lib/db/schema");
  const { cleanUpResumeStorage } = await import("@/server/modules/resume/resume.service");
  const account = await import("@/server/modules/account/account.service");

  const HOUR = 60 * 60_000;
  const ago = (ms: number) => new Date(Date.now() - ms);
  const folder = (userId: string) => `/resumes/${userId}/`;

  async function newUser() {
    const id = `t_${randomUUID()}`;
    await db.insert(user).values({ id, name: "Test", email: `${id}@test.local` });
    return id;
  }
  async function addResume(userId: string, values: Partial<typeof resumes.$inferInsert> = {}) {
    const [row] = await db.insert(resumes).values({ userId, fileName: "cv.pdf", mime: "application/pdf", sizeBytes: 1000, ...values }).returning();
    return row;
  }
  function putFile(userId: string, age: number) {
    const id = `file_${randomUUID()}`;
    store.files.set(id, { folder: folder(userId), createdAt: ago(age) });
    return id;
  }
  const resumeRow = async (id: string) => (await db.select().from(resumes).where(eq(resumes.id, id)))[0];

  beforeEach(() => {
    store.files.clear();
    store.deletedFolders.length = 0;
    store.sent.length = 0;
    store.gmailDisconnected.length = 0;
  });

  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
    await db.execute(sql`delete from companies where domain like 't\\_%.test'`);
  });

  it("removes abandoned uploads and their stray files, but keeps recent and confirmed ones", async () => {
    const userId = await newUser();
    const abandoned = await addResume(userId, { createdAt: ago(2 * HOUR) });
    const recent = await addResume(userId);
    const strayFile = putFile(userId, 2 * HOUR);
    const uploadingNow = putFile(userId, 60_000);
    const keptFile = putFile(userId, 3 * HOUR);
    await addResume(userId, { status: "parsed", imagekitFileId: keptFile, filePath: `${folder(userId)}cv.pdf` });

    const result = await cleanUpResumeStorage();
    expect(result).toMatchObject({ staleUploads: 1, strayFiles: 1 });
    expect(await resumeRow(abandoned.id)).toBeUndefined();
    expect(await resumeRow(recent.id)).toBeDefined();
    expect(store.files.has(strayFile)).toBe(false);
    expect(store.files.has(uploadingNow)).toBe(true);
    expect(store.files.has(keptFile)).toBe(true);
  });

  it("fails resumes stuck in parsing and deletes files of old failed resumes", async () => {
    const userId = await newUser();
    const stuck = await addResume(userId, { status: "parsing", updatedAt: ago(7 * HOUR) });
    const parsingNow = await addResume(userId, { status: "parsing" });
    const failedFile = putFile(userId, 30 * HOUR);
    const oldFailed = await addResume(userId, { status: "failed", imagekitFileId: failedFile, filePath: "x" });
    await db.execute(sql`update resumes set updated_at = now() - interval '25 hours' where id = ${oldFailed.id}`);

    const result = await cleanUpResumeStorage();
    expect(result).toMatchObject({ stuckParsing: 1, failedFiles: 1 });
    expect((await resumeRow(stuck.id)).status).toBe("failed");
    expect((await resumeRow(parsingNow.id)).status).toBe("parsing");
    expect(store.files.has(failedFile)).toBe(false);
    expect((await resumeRow(oldFailed.id)).imagekitFileId).toBeNull();
  });

  it("deletes an account's data, revokes Gmail, and asks Inngest to purge its files", async () => {
    const userId = await newUser();
    const [company] = await db.insert(companies).values({ domain: `${userId}.test`, name: "Acme" }).returning({ id: companies.id });
    const [entry] = await db.insert(pipelineEntries).values({ userId, companyId: company.id }).returning({ id: pipelineEntries.id });
    await db.insert(callbacks).values({ userId, entryId: entry.id, dueAt: new Date() });
    await addResume(userId, { status: "parsed" });

    expect(await account.deleteAccount(userId)).toEqual({ deleted: true });
    expect(store.gmailDisconnected).toEqual([userId]);
    expect(store.sent).toEqual([expect.objectContaining({ name: "account/deleted", data: { userId } })]);
    expect(await db.select().from(user).where(eq(user.id, userId))).toHaveLength(0);
    expect(await db.select().from(pipelineEntries).where(eq(pipelineEntries.userId, userId))).toHaveLength(0);
    expect(await db.select().from(callbacks).where(eq(callbacks.userId, userId))).toHaveLength(0);
    expect(await db.select().from(resumes).where(eq(resumes.userId, userId))).toHaveLength(0);
    // Companies are shared, so they stay.
    expect(await db.select().from(companies).where(eq(companies.id, company.id))).toHaveLength(1);

    putFile(userId, HOUR);
    expect(await account.purgeDeletedAccount(userId)).toEqual({ purged: true });
    expect(store.deletedFolders).toEqual([folder(userId)]);
    expect(store.files.size).toBe(0);
  });

  it("never purges the files of a user who still exists", async () => {
    const userId = await newUser();
    const file = putFile(userId, HOUR);
    expect(await account.purgeDeletedAccount(userId)).toEqual({ purged: false });
    expect(store.files.has(file)).toBe(true);
  });
});
