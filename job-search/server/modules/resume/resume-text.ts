import "server-only";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export class UnreadableResume extends Error {}

export const NOT_A_RESUME = "This doesn't look like a resume. Upload your resume or CV as a PDF, Word or text file.";

/**
 * A cheap check before any AI runs: a resume has a way to reach the person and
 * at least one usual section. Catches invoices, articles and blank templates.
 */
export function looksLikeResume(text: string): boolean {
  const contact = /[\w.+-]+@[\w-]+\.[\w.]+/.test(text) || /(?:\+?\d[\s-]?){10,13}/.test(text) || /linkedin\.com|github\.com/i.test(text);
  const sections = (text.match(/\b(education|experience|skills|projects?|internships?|work history|employment|certifications?|summary|objective|achievements)\b/gi) ?? [])
    .map((s) => s.toLowerCase().replace(/s$/, ""));
  return contact && new Set(sections).size >= 2;
}

/** Plain text from a PDF, Word (.docx), or text resume. Throws UnreadableResume if there's no usable text. */
export async function resumeToText(bytes: Uint8Array, fileName: string): Promise<string> {
  const name = fileName.toLowerCase();
  let text = "";
  if (name.endsWith(".pdf")) {
    const pdf = await getDocumentProxy(bytes);
    const out = await extractText(pdf, { mergePages: true });
    text = Array.isArray(out.text) ? out.text.join("\n") : out.text;
  } else if (name.endsWith(".docx")) {
    text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
  } else if (name.endsWith(".txt") || name.endsWith(".md")) {
    text = new TextDecoder().decode(bytes);
  } else {
    throw new UnreadableResume("Upload a PDF, Word (.docx) or text file.");
  }
  text = text.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 80) throw new UnreadableResume("We couldn't read text from that file. If it's a scanned PDF, upload a Word or text version.");
  return text.slice(0, 12000);
}
