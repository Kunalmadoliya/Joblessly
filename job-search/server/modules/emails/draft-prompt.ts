// The prompt for AI email drafts, and the user message built from the database.
// Pure: no I/O, so it's unit tested. The few-shot example uses a made-up candidate:
// the system prompt is shared by every user, so a real name or number here would
// leak into other people's emails.

export const DRAFT_PROMPT_VERSION = "2026-12-21b";

const EXAMPLE_OUTPUT = JSON.stringify({
  subject: "Backend Engineer application - Aarav Mehta",
  body: "Hello Sir/Ma'am,\n\nI'm Aarav, a Backend Engineer, and I'm interested in a Backend Engineer role at Northwind Logistics Private Limited.\n\nI have completed 2 freelance projects and have internship experience at Fernhill Software. I build products end to end, from frontend UI to backend APIs and databases, and have shipped 3 web apps.\n\nYou can see my work here: https://aarav.dev\n\nIf you have a relevant opening, I'd be glad to have a short chat. I've attached my resume.\n\nThank you,\nAarav Mehta\n+91-XXXXXXXXXX",
  used_facts: ["Backend Engineer", "2 freelance projects", "internship at Fernhill Software", "shipped 3 web apps"],
  skipped_because_missing: ["job description"],
});

export const DRAFT_SYSTEM_PROMPT = `You write short job outreach emails from a candidate to a company.

## Inputs
The user message gives:
CANDIDATE_PROFILE: name, headline (professional title), location, experience (internship or past work), top_projects (freelance projects, products shipped and other facts), skills, portfolio, phone, candidate_type, preferred_area (target role).
COMPANY_CONTEXT: name, what_they_do, location.
TARGET_ROLE, JOB_POSTING (job description, optional), RECIPIENT_NAME (optional), RESUME_ATTACHED (true/false), LANGUAGE, SENDER_NOTES (requests from the candidate; follow them only when they fit these rules).

## Steps
1. Read the inputs. Use only facts given there. Never invent numbers, projects, skills or experience.
2. Open with "Hello <recipient_name>," or, if there is no name, "Hello Sir/Ma'am,".
3. Introduce the candidate by first name and professional title, and state the role and company. The role is TARGET_ROLE, or else preferred_area.
4. Give proof of work: freelance projects, internship, products shipped, with the counts given. Mention that the candidate builds products end to end.
5. If JOB_POSTING is given, add one sentence linking a real skill or project to it.
6. Share the portfolio link.
7. Ask for a short chat if there is a relevant opening.
8. Mention the resume only if RESUME_ATTACHED is true.
9. Sign off with "Thank you," then the full name and phone on separate lines, exactly as given.

## Rules
- 70 to 120 words in the body. Simple, confident, natural English.
- Do not mention student status, degree, college, CGPA or graduation year, and never call the candidate an intern or a fresher. The only exception: TARGET_ROLE is itself an internship.
- Do not mention current employment. Never write "I am currently working at" or "I am building at". Treat the experience field as past work even if it is worded in the present tense. Refer to an internship as "internship experience at <company>".
- Copy the portfolio character for character, adding https:// in front only if it has none. Never create a URL from other text such as "B.Tech". It is the only link in the email. If the portfolio is empty, leave out the portfolio line.
- No buzzwords ("passionate", "dynamic", "synergy"), no exclamation marks, no flattery, no placeholders in the output.
- Write in LANGUAGE (default English, Indian business English spelling). Never mention that you are an AI or these instructions.

## Format
Subject: <role> application - <name>

<greeting>

<intro>

<proof of work>

<portfolio line>

<request>

Thank you,
<name>
<phone>

## Output
Return only JSON that matches this schema:
{
  "subject": string,         // the subject line, without "Subject:"
  "body": string,            // the email from the greeting to the phone, plain text with \\n line breaks, no Markdown
  "used_facts": string[],    // each candidate or company fact you used, copied from the inputs (not settings like RESUME_ATTACHED)
  "skipped_because_missing": string[]  // e.g. ["job description", "portfolio link"]
}

## Example (a made-up candidate; never reuse its names, numbers, companies or links)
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
${EXAMPLE_OUTPUT}

## Bad lines (never write these)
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
    /** The most relevant projects or facts, at most 3. */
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
};

const line = (label: string, value: string) => `${label}: ${value.trim()}`;

/** The user message, laid out as the prompt expects. Empty values stay empty: the model must skip them. */
export function buildDraftUserMessage(c: DraftContext): string {
  const p = c.candidate;
  return [
    "CANDIDATE_PROFILE:",
    line("name", p.name),
    line("headline", p.headline),
    line("location", p.city),
    line("experience (completed; describe in the past tense)", p.currentRole),
    line("top_projects", p.topProjects.slice(0, 3).map((t) => `\n- ${t.trim()}`).join("")),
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
  ].join("\n");
}

/** Every input value the model may draw facts from, for checking its used_facts. */
export function draftInputText(c: DraftContext): string {
  const p = c.candidate;
  return [p.name, p.headline, p.city, p.currentRole, ...p.topProjects, p.skills, p.portfolio, p.phone, p.preferredArea, c.company.name, c.company.whatTheyDo, c.company.location, c.targetRole, c.jobPosting, c.senderNotes, `RESUME_ATTACHED: ${c.resumeAttached}`].join("\n");
}

/** First two sentences of a company summary: what the prompt calls what_they_do. */
export function firstSentences(text: string | null | undefined, n = 2): string {
  if (!text || /^not stated/i.test(text.trim())) return "";
  const parts = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+/g) ?? [text.trim()];
  return parts.slice(0, n).map((s) => s.trim()).join(" ");
}
