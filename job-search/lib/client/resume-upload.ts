import { api, ApiError } from "./api";

export type ResumeResult = { resumeText: string; headline: string; targetRoles: string; signature: string; facts: number };

type UploadTicket = { resumeId: string; upload: { url: string; fields: Record<string, string | number> } };
type ResumeStatus = {
  id: string;
  status: "awaiting_upload" | "checking" | "parsing" | "parsed" | "failed" | "invalid_file" | "no_text" | "not_resume" | "needs_confirmation";
  error: string | null;
  docType: string | null;
  canConfirm: boolean;
  result: ResumeResult | null;
};

/** The resume gate wasn't sure the file is a resume. The user may confirm once with confirmResume(). */
export class ResumeNeedsConfirmation extends Error {
  constructor(
    public resumeId: string,
    message: string,
    public canConfirm: boolean,
  ) {
    super(message);
  }
}

const POLL_MS = 1500;
const GIVE_UP_MS = 3 * 60_000;
const WORKING = new Set<ResumeStatus["status"]>(["awaiting_upload", "checking", "parsing"]);

/**
 * Upload a resume straight to storage, then wait while the server checks and reads it.
 * 1. Ask our API for a one-time upload signature.
 * 2. Upload the file to ImageKit (it never passes through our server).
 * 3. Tell our API the upload finished; the resume gate and parsing run in the background.
 * 4. Poll until the profile is filled in, the file is turned away, or the user must confirm.
 */
export async function uploadResume(file: File): Promise<ResumeResult> {
  const ticket = await api<UploadTicket>("/api/v1/resumes/upload-url", {
    method: "POST",
    json: { fileName: file.name, size: file.size, mime: file.type },
  });

  const form = new FormData();
  for (const [k, v] of Object.entries(ticket.upload.fields)) form.set(k, String(v));
  form.set("file", file);
  const res = await fetch(ticket.upload.url, { method: "POST", body: form });
  const uploaded = (await res.json().catch(() => ({}))) as { fileId?: string };
  if (!res.ok || !uploaded.fileId) throw new ApiError("The upload didn't finish. Check your connection and try again.", res.status);

  const status = await api<ResumeStatus>(`/api/v1/resumes/${ticket.resumeId}/uploaded`, { method: "POST", json: { fileId: uploaded.fileId } });
  return waitForResume(status);
}

/** The user says the file is their resume: read it anyway. Allowed once per upload. */
export async function confirmResume(resumeId: string): Promise<ResumeResult> {
  const status = await api<ResumeStatus>(`/api/v1/resumes/${resumeId}/confirm-override`, { method: "POST" });
  return waitForResume(status);
}

async function waitForResume(first: ResumeStatus): Promise<ResumeResult> {
  let status = first;
  const deadline = Date.now() + GIVE_UP_MS;
  while (WORKING.has(status.status)) {
    if (Date.now() > deadline) throw new ApiError("Reading your resume is taking longer than usual. Refresh in a minute to see it.", 504);
    await new Promise((r) => setTimeout(r, POLL_MS));
    status = await api<ResumeStatus>(`/api/v1/resumes/${status.id}`);
  }
  if (status.status === "needs_confirmation") {
    throw new ResumeNeedsConfirmation(status.id, status.error ?? "We're not sure this is a resume.", status.canConfirm);
  }
  if (status.status !== "parsed" || !status.result) throw new ApiError(status.error ?? "Couldn't read that file.", 422);
  return status.result;
}
