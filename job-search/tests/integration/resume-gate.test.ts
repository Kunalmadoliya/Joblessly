import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { hasTestDb } from "./setup";

// Stand-ins for storage, AI and Inngest, so the gate runs against real Postgres only.
const stub = vi.hoisted(() => ({
  text: "",
  classification: { document_type: "resume", is_resume: true, confidence: 0.95, reason: "A CV" } as {
    document_type: string;
    is_resume: boolean;
    confidence: number;
    reason: string;
  },
  deleted: [] as string[],
  extractions: 0,
}));
vi.mock("@/server/integrations/imagekit", () => ({
  imagekitEnabled: () => true,
  IMAGEKIT_UPLOAD_URL: "https://upload.test",
  uploadSignature: () => ({ signature: "s", expire: 1, token: "t" }),
  downloadFile: async () => new Uint8Array([1, 2, 3]),
  deleteFile: async (id: string) => {
    stub.deleted.push(id);
  },
  getFile: async () => null,
  listFolder: async () => [],
  deleteFolder: async () => undefined,
}));
vi.mock("@/server/modules/resume/resume-text", async (orig) => ({
  ...(await orig<typeof import("@/server/modules/resume/resume-text")>()),
  readResumeFile: async () => ({ text: stub.text, pages: 1 }),
}));
vi.mock("@/server/integrations/openai", async (orig) => ({
  ...(await orig<typeof import("@/server/integrations/openai")>()),
  aiEnabled: () => true,
  classifyDocument: async () => stub.classification,
  profileFromResume: async () => {
    stub.extractions++;
    throw new Error("extraction must not run in these tests");
  },
}));
vi.mock("@/server/inngest/client", () => ({ inngest: { send: async () => ({ ids: [] }) } }));

const RESUME = `Priya Nair
priya.nair@example.com | +91 98765 43210
Summary
Frontend developer.
Experience
Frontend Intern, Lumen Labs, Jan 2025 - Present
Projects
ShopLite storefront
Education
B.Tech, 2021 - 2025
Skills
React, TypeScript
${Array.from({ length: 200 }, (_, i) => `w${i}`).join(" ")}`;
const INVOICE = `TAX INVOICE\nInvoice No 1\nBill To: Acme\nSubtotal 100\nAmount due 118\n${Array.from({ length: 200 }, (_, i) => `w${i}`).join(" ")}`;

describe.skipIf(!hasTestDb)("resume gate", async () => {
  const { db } = await import("@/lib/db");
  const { creditReservations, resumes, user } = await import("@/lib/db/schema");
  const resume = await import("@/server/modules/resume/resume.service");
  const billing = await import("@/server/modules/billing/billing.service");

  async function newUpload(status: "checking" | "needs_confirmation" = "checking") {
    const userId = `t_${randomUUID()}`;
    await db.insert(user).values({ id: userId, name: "Test", email: `${userId}@test.local` });
    const [row] = await db
      .insert(resumes)
      .values({ userId, fileName: "file.pdf", mime: "application/pdf", sizeBytes: 1000, status, imagekitFileId: `f_${userId}`, filePath: `/resumes/${userId}/file.pdf` })
      .returning();
    return { userId, resumeId: row.id, fileId: `f_${userId}` };
  }
  const reservations = async (userId: string) => db.select().from(creditReservations).where(eq(creditReservations.userId, userId));
  const rowOf = async (id: string) => (await db.select().from(resumes).where(eq(resumes.id, id)))[0];

  beforeEach(() => {
    stub.deleted = [];
    stub.extractions = 0;
  });
  afterAll(async () => {
    await db.execute(sql`delete from "user" where id like 't\\_%'`);
  });

  it("never extracts or charges for a file that isn't a resume, and deletes it at once", async () => {
    const { userId, resumeId, fileId } = await newUpload();
    stub.text = INVOICE;
    stub.classification = { document_type: "invoice", is_resume: false, confidence: 0.97, reason: "Has line items and totals" };

    expect(await resume.runResumeGate(userId, resumeId)).toBe("rejected");
    await resume.buildProfileFromResume(userId, resumeId);

    const row = await rowOf(resumeId);
    expect(row).toMatchObject({ status: "not_resume", docType: "invoice", rawText: null, imagekitFileId: null, filePath: null });
    expect(row.error).toMatch(/looks like an invoice/);
    expect(stub.deleted).toEqual([fileId]);
    expect(stub.extractions).toBe(0);
    expect(await reservations(userId)).toEqual([]);
    expect((await billing.usage(userId)).meters.resume_scan.used).toBe(0);
  });

  it("deletes ID documents and says not to upload them", async () => {
    const { userId, resumeId, fileId } = await newUpload();
    stub.text = INVOICE;
    stub.classification = { document_type: "id_document", is_resume: false, confidence: 0.99, reason: "An identity card" };
    await resume.runResumeGate(userId, resumeId);
    const row = await rowOf(resumeId);
    expect(row).toMatchObject({ status: "not_resume", docType: "id_document", rawText: null });
    expect(row.error).toMatch(/do not upload ID documents/);
    expect(stub.deleted).toEqual([fileId]);
    expect(await reservations(userId)).toEqual([]);
  });

  it("asks once when unsure, charging nothing until the user confirms", async () => {
    const { userId, resumeId } = await newUpload();
    stub.text = RESUME;
    stub.classification = { document_type: "cover_letter", is_resume: false, confidence: 0.55, reason: "Unsure" };

    expect(await resume.runResumeGate(userId, resumeId)).toBe("needs_confirmation");
    expect(await reservations(userId)).toEqual([]);
    expect(stub.deleted).toEqual([]);

    const confirmed = await resume.confirmOverride(userId, resumeId);
    expect(confirmed.status).toBe("checking");
    expect(await resume.runResumeGate(userId, resumeId)).toBe("extract");
    const rows = await reservations(userId);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ meter: "resume_scan", status: "reserved" });
    expect((await rowOf(resumeId)).status).toBe("parsing");

    // The override can't be used a second time.
    await db.update(resumes).set({ status: "needs_confirmation" }).where(eq(resumes.id, resumeId));
    await expect(resume.confirmOverride(userId, resumeId)).rejects.toMatchObject({ status: 409, code: "override_used" });
  });

  it("reserves one resume scan when a real resume passes", async () => {
    const { userId, resumeId } = await newUpload();
    stub.text = RESUME;
    stub.classification = { document_type: "resume", is_resume: true, confidence: 0.96, reason: "A CV" };
    expect(await resume.runResumeGate(userId, resumeId)).toBe("extract");
    expect(await reservations(userId)).toHaveLength(1);
    // Running the gate again does nothing: the resume has moved on.
    expect(await resume.runResumeGate(userId, resumeId)).toBe("skipped");
    expect(await reservations(userId)).toHaveLength(1);
  });

  it("pauses uploads for 15 minutes after 3 rejections in a row", async () => {
    const { userId } = await newUpload();
    await db.delete(resumes).where(eq(resumes.userId, userId));
    for (let i = 0; i < 3; i++) {
      await db.insert(resumes).values({ userId, fileName: `x${i}.pdf`, mime: "application/pdf", sizeBytes: 10, status: "not_resume" });
    }
    await expect(resume.requestUpload(userId, { fileName: "cv.pdf", size: 1000, mime: "application/pdf" })).rejects.toMatchObject({
      status: 429,
      code: "resume_cooldown",
    });
  });
});
