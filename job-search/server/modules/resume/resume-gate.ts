// The resume gate: decides whether an uploaded file is a resume before any extraction runs.
// Pure functions only (no AI, no I/O), so every rule here is unit tested.

export const GATE = {
  maxPages: 6,
  minChars: 200,
  minWords: 200,
  maxWords: 6000,
  /** Classifier confidence needed to accept or reject without asking the user. */
  sure: 0.8,
  /** Rejections in a row that start a cooldown, and how long it lasts. */
  rejectionsForCooldown: 3,
  cooldownMs: 15 * 60_000,
} as const;

export const DOCUMENT_TYPES = ["resume", "cover_letter", "job_description", "invoice", "id_document", "academic_paper", "certificate", "other"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export type Classification = { document_type: DocumentType; is_resume: boolean; confidence: number; reason: string };

const HEADINGS = ["education", "experience", "work experience", "skills", "projects", "summary", "objective", "certifications", "internships", "achievements", "employment"];

/** Section headings found at the start of a line, lowercased, without repeats. */
export function detectHeadings(text: string): string[] {
  const found = new Set<string>();
  for (const raw of text.split("\n")) {
    const line = raw.trim().toLowerCase().replace(/[:\-–—|•]+$/g, "").trim();
    if (line.length > 40) continue;
    for (const h of HEADINGS) if (line === h || line.startsWith(`${h} `) || line.endsWith(` ${h}`)) found.add(h === "work experience" ? "experience" : h);
  }
  return [...found];
}

export type HeuristicResult = {
  score: number;
  /** Strong enough on its own to let a confident "resume" classification through. */
  passes: boolean;
  /** So clearly not a resume that, with AI off, it's rejected outright. */
  clearFail: boolean;
  /** Mentions of identity documents. */
  looksLikeId: boolean;
  headings: string[];
  signals: string[];
};

const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

/** Signals for and against "this is a resume". */
export function scoreResumeText(text: string): HeuristicResult {
  const t = text.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean).length;
  const headings = detectHeadings(text);
  const signals: string[] = [];
  let score = 0;
  const add = (points: number, why: string) => {
    score += points;
    signals.push(`${points > 0 ? "+" : ""}${points} ${why}`);
  };

  const hasEmail = /[\w.+-]+@[\w-]+\.[\w.]+/.test(text);
  const hasPhone = /(?:\+?\d[\s-]?){10,13}/.test(text);
  if (hasEmail || hasPhone) add(2, "contact details");
  if (headings.length) add(Math.min(headings.length, 4), `${headings.length} section headings`);
  if (/\b(19|20)\d{2}\s*[-–—to]+\s*((19|20)\d{2}|present|current|now)\b/i.test(text) || /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(19|20)\d{2}\b/i.test(text)) {
    add(1, "date ranges");
  }
  if (words >= GATE.minWords && words <= GATE.maxWords) add(1, "resume length");
  else if (words > GATE.maxWords) add(-2, "too long for a resume");

  const invoice = count(t, /\b(invoice|bill to|amount due|subtotal|gstin|tax invoice|hsn|due date|unit price)\b/g);
  if (invoice) add(-Math.min(invoice * 2, 6), "invoice terms");
  if (/terms (and|&) conditions/.test(t)) add(-2, "terms and conditions");

  const idTerms = count(t, /\b(aadhaar|aadhar|unique identification authority|permanent account number|income tax department|passport no|republic of india|govt\.? of india|government of india|date of birth|dob)\b/g);
  const looksLikeId = idTerms >= 2 || /\b(aadhaar|aadhar|permanent account number|passport no)\b/.test(t);
  if (looksLikeId) add(-6, "identity document terms");

  const jd = count(t, /\b(responsibilities|requirements|we are looking for|about the role|what you('|’)ll do|job description|who you are|apply now|qualifications required)\b/g);
  if (jd >= 2) add(-Math.min(jd, 4), "job description wording");

  if (/\babstract\b/.test(t) && /\breferences\b/.test(t)) add(-4, "academic paper structure");
  if (/\bcertificate of (completion|achievement|participation)\b|\bthis is to certify\b/.test(t)) add(-3, "certificate wording");

  const passes = score >= 4 && (hasEmail || hasPhone) && headings.length >= 2 && !looksLikeId;
  return { score, passes, clearFail: score <= 0, looksLikeId, headings, signals };
}

export type GateOutcome =
  | { kind: "extract" }
  | { kind: "not_resume"; docType: DocumentType; message: string }
  | { kind: "id_document"; message: string }
  | { kind: "needs_confirmation"; docType: DocumentType; message: string };

const LABEL: Record<DocumentType, string> = {
  resume: "a resume",
  cover_letter: "a cover letter",
  job_description: "a job description",
  invoice: "an invoice",
  id_document: "an ID document",
  academic_paper: "an academic paper",
  certificate: "a certificate",
  other: "something else",
};

export const ID_DOCUMENT_MESSAGE = "Please do not upload ID documents. We've deleted the file. Upload your resume instead.";

/**
 * What to do with a file. `classification` is null when AI is off.
 * `overrideUsed`: the user already said "this is my resume" once for this upload.
 */
export function decideGate(h: HeuristicResult, classification: Classification | null, overrideUsed: boolean): GateOutcome {
  const c = classification;
  // ID documents are rejected even with an override: we must not keep them.
  if (c?.document_type === "id_document" || (h.looksLikeId && !(c?.is_resume && c.confidence >= GATE.sure))) {
    return { kind: "id_document", message: ID_DOCUMENT_MESSAGE };
  }
  if (overrideUsed) return { kind: "extract" };

  if (!c) {
    if (h.passes) return { kind: "extract" };
    if (h.clearFail) return { kind: "not_resume", docType: "other", message: notResumeMessage("other") };
    return { kind: "needs_confirmation", docType: "other", message: confirmMessage("other") };
  }
  if (h.passes && c.is_resume && c.confidence >= GATE.sure) return { kind: "extract" };
  if (!c.is_resume && c.confidence >= GATE.sure) return { kind: "not_resume", docType: c.document_type, message: notResumeMessage(c.document_type) };
  return { kind: "needs_confirmation", docType: c.document_type, message: confirmMessage(c.document_type) };
}

export function notResumeMessage(t: DocumentType) {
  return t === "other" || t === "resume"
    ? "This doesn't look like a resume, so we didn't read it. Upload your resume or CV as a PDF or Word file."
    : `This looks like ${LABEL[t]}, not a resume, so we didn't read it. Upload your resume or CV as a PDF or Word file.`;
}

export function confirmMessage(t: DocumentType) {
  const like = t === "resume" || t === "other" ? "" : ` It looks a bit like ${LABEL[t]}.`;
  return `We're not sure this is a resume.${like} If it is, confirm and we'll read it. You can do this once for this file.`;
}

/** After extraction: does the result look like a real resume profile? Needs 2 of 5. */
export function profileLooksReal(p: { name: string; hasContact: boolean; education: string; hasExperienceOrProjects: boolean; skills: string }) {
  const parts = [p.name.trim() !== "", p.hasContact, p.education.trim() !== "", p.hasExperienceOrProjects, p.skills.trim() !== ""];
  return parts.filter(Boolean).length >= 2;
}

/** Statuses that count as a rejection, for the cooldown. */
export const REJECTED_STATUSES = ["invalid_file", "no_text", "not_resume"] as const;

/** True when the last N uploads were all rejected and the newest was recent. */
export function inCooldown(recent: { status: string; updatedAt: Date }[], now: Date) {
  if (recent.length < GATE.rejectionsForCooldown) return false;
  const lastN = recent.slice(0, GATE.rejectionsForCooldown);
  const allRejected = lastN.every((r) => (REJECTED_STATUSES as readonly string[]).includes(r.status));
  return allRejected && now.getTime() - lastN[0].updatedAt.getTime() < GATE.cooldownMs;
}
