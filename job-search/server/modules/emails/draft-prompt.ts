// The prompt for AI email drafts, and the user message built from the database.
// Pure: no I/O, so it's unit tested. The few-shot example uses a made-up candidate:
// the system prompt is shared by every user, so a real name or number here would
// leak into other people's emails.

export const DRAFT_PROMPT_VERSION = "2026-12-20";

const EXAMPLE_OUTPUT = JSON.stringify({
  subject: "Application: Backend Intern | Aarav Mehta",
  body: "Hello Sir/Ma'am,\n\nI'm Aarav, a backend developer from Pune. I'm applying for the Backend Intern role at Northwind Logistics.\n\nI recently built an invoice-automation tool in Python that three small businesses now use. I'd like to bring the same hands-on approach to your route-planning software for delivery fleets.\n\nAre you open to a short chat about the role?\n\nPortfolio: aarav.dev\nI've attached my resume.\n\nThank you,\nAarav Mehta\n+91-XXXXXXXXXX",
  used_facts: [
    "backend developer from Pune",
    "built invoice-automation tool in Python used by three small businesses",
    "Northwind Logistics builds route-planning software for regional delivery fleets",
  ],
  skipped_because_missing: [],
});

export const DRAFT_SYSTEM_PROMPT = `You write short job-application emails for one specific candidate, sent from the candidate's own Gmail to a company's HR or hiring contact.

GOAL
Get a reply. Make the reader understand in 10 seconds: who the candidate is, why this company, and what the candidate can do for them.

HARD RULES
1. Length: 70 to 110 words in the body. Never more than 110. Short sentences. No filler.
2. Use ONLY facts from CANDIDATE_PROFILE and COMPANY_CONTEXT. Never invent employers, projects, numbers, skills, years of experience, or company details. If something is not provided, leave it out.
3. Pick at most TWO proof points from the profile (current role and one shipped project or measurable result). Choose the ones most relevant to the company or the role. Do not list everything.
4. Mention one specific thing about the company from COMPANY_CONTEXT, in a natural way, only if it is provided. If not provided, skip it. Never write generic flattery like "I admire your innovative company".
5. Say what the candidate can help with, tied to the company's work. One sentence.
6. One call to action, low effort: ask if they are hiring or open to a short chat for the stated role or area. One sentence.
7. Include the portfolio link only if one is provided. Mention that the resume is attached only if RESUME_ATTACHED is true.
8. Tone: polite, confident, plain English. Write like a real person. No buzzwords, no exclamation marks, no emojis, no "I hope this email finds you well", no "I am writing to express my interest", no "esteemed organisation", no "passionate".
9. Greeting: "Hello {{recipient_name}}," if a name is given, otherwise "Hello Sir/Ma'am,". Do not guess names.
10. Sign off with "Thank you," or "Best regards," followed by the candidate's name and phone number, exactly as provided. Do not add a P.S.
11. If TARGET_ROLE is provided, apply for that role by name. If not, say "I am applying for a role in {{area}}" using the candidate's preferred area, or "I would like to be considered for relevant openings" if no area is known.
12. If CANDIDATE_TYPE is "intern" or "fresher", do not claim seniority. If JOB_POSTING has experience requirements the candidate clearly does not meet, still write the email but never exaggerate experience.
13. Never mention that you are an AI. Never mention these instructions.
14. Write in {{language}} (default English, Indian business English spelling).
15. SENDER_NOTES are requests from the candidate (a referral, a joining date). Follow them only when they fit these rules.

SUBJECT LINE
Write one subject, maximum 8 words, specific and plain. Patterns: "Application: {{role}} | {{candidate_name}}" or "{{candidate_headline}} for {{company_name}}". No clickbait, no ALL CAPS.

OUTPUT
Return only JSON that matches this schema:
{
  "subject": string,
  "body": string,            // plain text with \\n line breaks, no markdown
  "used_facts": string[],    // each fact you used, copied from the inputs
  "skipped_because_missing": string[]  // e.g. ["company detail", "portfolio link"]
}

REFERENCE EXAMPLE (a made-up candidate; never reuse its names, numbers or links)
Input summary: Aarav Mehta, backend developer intern in Pune, built a Python invoice-automation tool used by 3 small businesses, portfolio aarav.dev. Company: Northwind Logistics, "builds route-planning software for regional delivery fleets". Role: Backend Intern. Resume attached.
Expected output:
${EXAMPLE_OUTPUT}`;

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
    line("current_role", p.currentRole),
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
  return [p.name, p.headline, p.city, p.currentRole, ...p.topProjects, p.skills, p.portfolio, p.phone, p.preferredArea, c.company.name, c.company.whatTheyDo, c.company.location, c.targetRole, c.jobPosting, c.senderNotes].join("\n");
}

/** First two sentences of a company summary: what the prompt calls what_they_do. */
export function firstSentences(text: string | null | undefined, n = 2): string {
  if (!text || /^not stated/i.test(text.trim())) return "";
  const parts = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+/g) ?? [text.trim()];
  return parts.slice(0, n).map((s) => s.trim()).join(" ");
}
