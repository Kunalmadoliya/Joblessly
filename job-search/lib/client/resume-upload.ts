import { api, ApiError } from "./api";

export type ResumeResult = { resumeText: string; headline: string; targetRoles: string; signature: string; facts: number };

type UploadTicket = { resumeId: string; upload: { url: string; fields: Record<string, string | number> } };
type ResumeStatus = { id: string; status: "awaiting_upload" | "parsing" | "parsed" | "failed"; error: string | null; result: ResumeResult | null };

const POLL_MS = 1500;
const GIVE_UP_MS = 3 * 60_000;

/**
 * Upload a resume straight to storage, then wait while the server reads it.
 * 1. Ask our API for a one-time upload signature.
 * 2. Upload the file to ImageKit (it never passes through our server).
 * 3. Tell our API the upload finished; parsing runs in the background.
 * 4. Poll until the profile is filled in.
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

  let status = await api<ResumeStatus>(`/api/v1/resumes/${ticket.resumeId}/uploaded`, { method: "POST", json: { fileId: uploaded.fileId } });
  const deadline = Date.now() + GIVE_UP_MS;
  while (status.status === "parsing" || status.status === "awaiting_upload") {
    if (Date.now() > deadline) throw new ApiError("Reading your resume is taking longer than usual. Refresh in a minute to see it.", 504);
    await new Promise((r) => setTimeout(r, POLL_MS));
    status = await api<ResumeStatus>(`/api/v1/resumes/${ticket.resumeId}`);
  }
  if (status.status === "failed" || !status.result) throw new ApiError(status.error ?? "Couldn't read that file.", 422);
  return status.result;
}
