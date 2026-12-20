import "server-only";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { GATE } from "./resume-gate";

/** A resume problem whose message is safe to show the user. */
export class UnreadableResume extends Error {}
/** Wrong type, too many pages, or a file that won't open. */
export class InvalidResumeFile extends UnreadableResume {}
/** The file opened but holds almost no text (a scan or a photo). */
export class NoResumeText extends UnreadableResume {}

export const ONLY_PDF_OR_WORD = "Upload your resume as a PDF or Word (.docx) file.";
export const TOO_MANY_PAGES = `That file has more than ${GATE.maxPages} pages. A resume is usually 1 or 2. Upload just your resume.`;
export const NO_TEXT =
  "We couldn't read text from that file. It may be a scan or a photo. Upload a text-based PDF: export it from Word or Google Docs instead of scanning it.";

/** Plain text and page count (null for Word files) from a PDF or Word resume. */
export async function readResumeFile(bytes: Uint8Array, fileName: string): Promise<{ text: string; pages: number | null }> {
  const name = fileName.toLowerCase();
  let text = "";
  let pages: number | null = null;
  try {
    if (name.endsWith(".pdf")) {
      const pdf = await getDocumentProxy(bytes);
      pages = pdf.numPages;
      if (pages > GATE.maxPages) throw new InvalidResumeFile(TOO_MANY_PAGES);
      const out = await extractText(pdf, { mergePages: true });
      text = Array.isArray(out.text) ? out.text.join("\n") : out.text;
    } else if (name.endsWith(".docx")) {
      text = (await mammoth.extractRawText({ buffer: Buffer.from(bytes) })).value;
    } else {
      throw new InvalidResumeFile(ONLY_PDF_OR_WORD);
    }
  } catch (err) {
    if (err instanceof UnreadableResume) throw err;
    // A broken or password-protected file.
    throw new InvalidResumeFile("That file won't open. It may be damaged or password-protected. Save it again as a PDF and upload it.");
  }
  text = text.replace(/\u0000/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < GATE.minChars) throw new NoResumeText(NO_TEXT);
  return { text: text.slice(0, 12000), pages };
}
