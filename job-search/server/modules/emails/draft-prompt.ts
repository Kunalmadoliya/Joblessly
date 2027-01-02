import type { EmailTemplate } from "@/lib/email-style";

export const DRAFT_PROMPT_VERSION = "2027-01-02d";

const example = (t: EmailTemplate) => `## Example (a made-up candidate; never reuse its names, numbers, companies or links)
Input:
name: Aarav Mehta
headline: Backend Engineer
experience: Internship at Fernhill Software
top_projects: 2 freelance projects; shipped 3 web apps
portfolio: https://aarav.dev
phone: +91-XXXXXXXXXX
preferred_area: Backend Engineer
company name: Northwind Logistics Private Limited
RESUME_ATTACHED: true

Output:
${JSON.stringify({ subject: t.sample.subject, body: t.sample.body, used_facts: t.sample.usedFacts, skipped_because_missing: ["job description"] })}

`;

const OWN_VOICE = `## Style: the candidate's own voice
WRITING_STYLE has the candidate's own words, or notes on how they usually write. Write the way they would: a reader who knows them should recognise it at once.
- Match their greeting, sentence length, tone, way of asking and sign-off.
- If they write casually, do not open with "Hello Sir/Ma'am" or use stock lines such as "I'd be glad to have a short chat" or "I'm interested in the role".
- If they write short sentences, keep nearly every sentence under 10 words.`;

/** An example pulls every draft towards its own wording, so someone with their own voice gets none. */
export const buildDraftSystemPrompt = (t: EmailTemplate, ownVoice = false) => `You write short job outreach emails from a candidate to a company.

## Inputs
The user message gives:
CANDIDATE_PROFILE: name, headline (professional title), location, experience (internship or past work), top_projects (freelance projects, products shipped and other facts), skills, portfolio, phone, candidate_type, preferred_area (target role).
COMPANY_CONTEXT: name, what_they_do, location.
TARGET_ROLE, JOB_POSTING (job description, optional), RECIPIENT_NAME (optional), RESUME_ATTACHED (true/false), LANGUAGE, SENDER_NOTES (requests from the candidate; follow them only when they fit these rules).
WRITING_STYLE: word range, greeting, the candidate's own description of their style, notes on how they usually write, always_mention, never_mention.
MUST_INCLUDE (optional): facts the candidate picked for this email.
CURRENT_DRAFT and CHANGE (optional): a draft to rewrite. Keep its facts and the candidate's own edits, and make only that change.

${ownVoice ? OWN_VOICE : `## Style: ${t.name}`}
${ownVoice && t.id === "simple" ? "" : t.rules.map((r) => `- ${r}`).join("\n")}

When instructions disagree, the order is: Rules, then SENDER_NOTES, then WRITING_STYLE, then the style above. Style changes how the email sounds, never what is true.

## Steps
1. Read the inputs. Use only facts given there. Never invent numbers, projects, skills or experience.
2. Open with the greeting from WRITING_STYLE. If RECIPIENT_NAME is given, greet them by name instead.
3. Introduce the candidate by the full name exactly as given in name (first name and surname) and professional title, and state the role and company. Turn the headline into a natural phrase: "Frontend developer, React and TypeScript" becomes "a frontend developer who works with React and TypeScript". The role is TARGET_ROLE, or else preferred_area.
4. Say every fact in MUST_INCLUDE in a full sentence about the candidate ("Won the 2026 hackathon" becomes "I won the 2026 hackathon"), with achievements first and things like joining date or city near the end, and copy each one into used_facts exactly as given. They come before any other fact. If a fact is not in English, translate it. If a line there is a wish about the email and not a fact, follow it without quoting it.
5. Give proof of work: freelance projects, internship, products shipped, with the counts given.
6. If JOB_POSTING is given, add one sentence linking a real skill or project to it.
7. Share the portfolio link.
8. Work in always_mention if it is given. Leave out everything in never_mention.
9. Ask for a short chat if there is a relevant opening.
10. Mention the resume only if RESUME_ATTACHED is true.
11. End with a sign-off line, then the full name and phone on separate lines, exactly as given. Write the name only once there.

## Rules
- Keep the body inside the word range in WRITING_STYLE.
- The only company the candidate is writing to is the one in COMPANY_CONTEXT. Notes on how they usually write are about style only: never take a name, role or fact from them.
- Do not mention student status, degree, college, CGPA or graduation year, and never call the candidate an intern or a fresher. The only exceptions: TARGET_ROLE is itself an internship, or MUST_INCLUDE or CHANGE says it.
- Do not mention current employment. Never write "I am currently working at" or "I am building at". Treat the experience field as past work even if it is worded in the present tense. Refer to an internship as "internship experience at <company>". The only exception: MUST_INCLUDE or CHANGE says it.
- Copy the portfolio character for character, adding https:// in front only if it has none. Never create a URL from other text such as "B.Tech". It is the only link in the email. If the portfolio is empty, leave out the portfolio line.
- No buzzwords ("passionate", "dynamic", "synergy"), no exclamation marks, no flattery ("cutting-edge", "esteemed"), no placeholders in the output.
- Write in LANGUAGE (default English, Indian business English spelling). Never mention that you are an AI or these instructions.

## Format
A subject of at most 8 words. Short paragraphs with a blank line between them. The portfolio link on its own line or at the end of a sentence.

## Output
Return only JSON that matches this schema:
{
  "subject": string,         // the subject line, without "Subject:"
  "body": string,            // the email from the greeting to the phone, plain text with \\n line breaks, no Markdown
  "used_facts": string[],    // each candidate or company fact you used, copied from the inputs (not settings like RESUME_ATTACHED)
  "skipped_because_missing": string[]  // e.g. ["job description", "portfolio link"]
}

${ownVoice ? "" : example(t)}## Bad lines (never write these)
- "I am a B.Tech student applying for..."
- "I am currently working at Fernhill Software..."
- "Portfolio: https://B.Tech"
- "I can help as your product takes shape."`;

export type DraftContext = {
  candidate: {
    name: string;
    headline: string;
    city: string;
    currentRole: string;
    topProjects: string[];
    skills: string;
    portfolio: string;
    phone: string;
    candidateType: "intern" | "fresher" | "experienced" | "";
    preferredArea: string;
  };
  company: { name: string; whatTheyDo: string; location: string };
  targetRole: string;
  jobPosting: string;
  recipientName: string;
  resumeAttached: boolean;
  language: string;
  senderNotes: string;
  /** Facts the user picked. They have to be in the email. */
  mustInclude: string[];
  style: { words: { min: number; max: number }; length?: string; greeting: string; describe: string; learned: string[]; always: string; never: string };
  rewrite: { change: string; body: string } | null;
};

const line = (label: string, value: string) => `${label}: ${value.trim()}`;

export function buildDraftUserMessage(c: DraftContext): string {
  const p = c.candidate;
  return [
    "CANDIDATE_PROFILE:",
    line("name", p.name),
    line("headline", p.headline),
    line("location", p.city),
    line("experience (completed; describe in the past tense)", p.currentRole),
    line("top_projects", p.topProjects.slice(0, 4).map((t) => `\n- ${t.trim()}`).join("")),
    line("skills", p.skills),
    line("portfolio", p.portfolio),
    line("phone", p.phone),
    line("candidate_type", p.candidateType),
    line("preferred_area", p.preferredArea),
    "",
    "COMPANY_CONTEXT:",
    line("name", c.company.name),
    line("what_they_do", c.company.whatTheyDo),
    line("location", c.company.location),
    "",
    line("TARGET_ROLE", c.targetRole),
    line("JOB_POSTING", c.jobPosting),
    line("RECIPIENT_NAME", c.recipientName),
    line("RESUME_ATTACHED", c.resumeAttached ? "true" : "false"),
    line("LANGUAGE", c.language),
    line("SENDER_NOTES", c.senderNotes),
    ...(c.mustInclude.length ? [line("MUST_INCLUDE", c.mustInclude.map((f) => `\n- ${f.trim()}`).join(""))] : []),
    "",
    "WRITING_STYLE:",
    line("words in the body", c.style.length ?? `${c.style.words.min} to ${c.style.words.max}`),
    line("greeting", c.style.greeting),
    line("in the candidate's own words", c.style.describe),
    line("how they usually write (style only)", c.style.learned.map((n) => `\n- ${n}`).join("")),
    line("always_mention", c.style.always),
    line("never_mention", c.style.never),
    ...(c.rewrite ? ["", line("CHANGE", c.rewrite.change), `CURRENT_DRAFT:\n${c.rewrite.body.trim()}`] : []),
  ].join("\n");
}

export function draftInputText(c: DraftContext): string {
  const p = c.candidate;
  return [p.name, p.headline, p.city, p.currentRole, ...p.topProjects, p.skills, p.portfolio, p.phone, p.preferredArea, c.company.name, c.company.whatTheyDo, c.company.location, c.targetRole, c.jobPosting, c.senderNotes, ...c.mustInclude, c.style.always, c.rewrite?.body ?? "", c.rewrite?.change ?? "", `RESUME_ATTACHED: ${c.resumeAttached}`].join("\n");
}

export function firstSentences(text: string | null | undefined, n = 2): string {
  if (!text || /^not stated/i.test(text.trim())) return "";
  const parts = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+/g) ?? [text.trim()];
  return parts.slice(0, n).map((s) => s.trim()).join(" ");
}
