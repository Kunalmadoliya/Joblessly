import "server-only";
import OpenAI from "openai";
import { z } from "zod";
import { env, features } from "@/lib/env";

// OpenAI calls and their prompts. Every call runs inside an Inngest step (or a short
// request), so it must finish well within the step's time limit.

/** Per request. The SDK's default is 10 minutes, longer than any step may run. */
export const OPENAI_TIMEOUT_MS = 60_000;

const g = globalThis as unknown as { __openai?: OpenAI };
function client() {
  // One quick retry for a dropped connection; Inngest retries the step for anything longer.
  g.__openai ??= new OpenAI({ apiKey: env().OPENAI_API_KEY, timeout: OPENAI_TIMEOUT_MS, maxRetries: 1 });
  return g.__openai;
}

export const aiEnabled = () => features.openai();

async function jsonCompletion<S extends z.ZodType>(schema: S, system: string, user: string, maxTokens = 1200): Promise<z.infer<S>> {
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    { role: "system", content: `${system}\nReply with one JSON object only.` },
    { role: "user", content: user },
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await client().chat.completions.create({
      model: env().OPENAI_MODEL,
      messages,
      response_format: { type: "json_object" },
      max_completion_tokens: maxTokens,
    });
    const content = res.choices[0]?.message?.content ?? "{}";
    let raw: unknown;
    try {
      raw = JSON.parse(content);
    } catch {
      raw = {};
    }
    const parsed = schema.safeParse(raw);
    if (parsed.success) return parsed.data;
    messages.push({ role: "assistant", content }, { role: "user", content: `That JSON was invalid: ${parsed.error.message}. Fix it.` });
  }
  throw new Error("The AI reply did not match the expected format.");
}

export async function guessDomain(companyName: string): Promise<string | null> {
  if (!aiEnabled()) return null;
  const out = await jsonCompletion(
    z.object({ domain: z.string().nullable() }),
    "You map a company name to its official website domain. If you are not confident, return null. Never invent.",
    `Company: ${companyName}\nReturn {"domain": "example.com" | null}`,
    200,
  ).catch(() => ({ domain: null }));
  return out.domain;
}

export const companySummary = z.object({
  summary: z.string().max(900),
  industry: z.string().max(80),
  sizeHint: z.string().max(80),
  hiringRoles: z.array(z.string().max(60)).max(8),
});
export type CompanySummary = z.infer<typeof companySummary>;

export async function summarizeCompany(input: { name: string; domain: string; title: string; description: string; siteText: string }) {
  return jsonCompletion(
    companySummary,
    "You brief a job seeker about a company using only the website text provided. Be specific and factual; say 'Not stated' when the site doesn't say. No marketing language.",
    `Company: ${input.name} (${input.domain})
Page title: ${input.title}
Meta description: ${input.description}
Website text:
${input.siteText.slice(0, 10_000)}

Return {"summary": "3-4 sentences: what they make, for whom, where they are", "industry": "...", "sizeHint": "e.g. 50-200 people, or Not stated", "hiringRoles": ["roles this company likely hires for"]}`,
  );
}

/**
 * How cold emails should read. The examples set the tone only: their names, numbers and links
 * belong to made-up senders and must never appear in a real draft.
 */
const COLD_EMAIL_SYSTEM = `You write cold emails from a job seeker in India to a company's HR or hiring team.
Write the way a sincere fresher writes to HR: very plain, simple English, short lines, polite and direct. It should read like a person wrote it, not a template.

Shape of the body, each part its own short paragraph:
1. "Hello Sir/Ma'am," (or "Hello <first name>," only if the address clearly gives a person's name).
2. Who they are in one line: first name, what they do, city if known. Then why they're writing: interest in a role at this company.
3. Proof in 1 or 2 lines: the strongest one or two things from their resume or remembered facts, like a project by name with what it does, or a current job or internship.
4. What they can bring to this company in 1 line, tied to what the company actually does (use the company summary). Example: "I can help your team ship AI features in your product faster."
5. One link only, on its own line as "Portfolio: https://...". Use the portfolio or personal website; only if there is none, use LinkedIn. Never add GitHub, X, LinkedIn or other profiles next to it: they're on the portfolio. Always write the full address with https://.
6. If the resume is attached: "I've attached my resume for your reference." If not, don't mention an attachment.
7. "Thank you for your time." Then "Best regards," and from the signature only the full name and the phone number, each on its own line. No email address (the email comes from it) and no links in the sign-off.

Rules:
- 80 to 140 words in the body. Plain text, no markdown, no bullet points, no placeholders like [Name].
- Use the sender's real facts only. Never invent projects, numbers, companies, skills or links.
- At most two numbers in the whole email, not counting the phone number. No long lists of skills or tools.
- Exactly one link in the whole email.
- No buzzwords or filler: not "passionate", "synergy", "leverage", "I hope this email finds you well", "esteemed organization". No exclamation marks.
- Subject: short and plain, like "Application for <role> opportunity at <company>". Add "Referred by <name>" only if the sender says they were referred.
- If the sender's extra instructions mention a referral, a joining date or anything else, include it naturally in the right paragraph.
- Remembered facts include past outcomes. If an approach got replies before, lean on it; if one was rejected, try a different angle.

Example 1 (tone only):
Subject: Application for GenAI Engineer opportunity at Brightpath
Hello Sir/Ma'am,

I'm Aman, a full stack developer from Pune. I'm reaching out to express my interest in GenAI engineering opportunities at Brightpath.

I've built AI apps using LLMs and RAG, and I'm currently working as an SDE intern at Lumen Labs.

I can help your team add reliable AI features to your learning platform.

You can check out my work here:
Portfolio: https://aman.example.dev

I've attached my resume for your reference.

Thank you for your time.
Best regards,
Aman Verma
+91 90000 00000

Example 2 (tone only, with a referral):
Subject: Application for Full Stack Engineer opportunity at Orbit, referred by Rahul Sir
Hello Ma'am,

I'm Aman, a full stack developer from Pune. I recently spoke with Rahul Sir, and he mentioned that he would share my details with you.

I've shipped production web apps, including FormPilot, an AI form builder, and DocAsk, a document Q&A tool with page citations.

I'd like to explore full stack roles at Orbit, and I can help build and ship your customer-facing features quickly.

Portfolio: https://aman.example.dev

I've attached my resume for your reference.

Thank you for your time.
Best regards,
Aman Verma`;

export const emailDraft = z.object({ subject: z.string().min(3).max(140), body: z.string().min(20).max(4000) });
export type EmailDraft = z.infer<typeof emailDraft>;

export async function draftColdEmail(input: {
  senderName: string;
  headline: string;
  resumeText: string;
  targetRoles: string;
  signature: string;
  company: { name: string; summary: string | null; hiringRoles: string[] };
  toAddress: string;
  instructions?: string;
  memories?: string[];
  /** The sender's resume file goes out with this email. */
  resumeAttached?: boolean;
}) {
  return jsonCompletion(emailDraft, COLD_EMAIL_SYSTEM, `Resume attached to this email: ${input.resumeAttached ? "yes" : "no"}
Sender: ${input.senderName}
Headline: ${input.headline || "Not given"}
Target roles: ${input.targetRoles || "Not given"}
Resume:
${input.resumeText.slice(0, 5000) || "Not given"}
Signature:
${input.signature || input.senderName}

Company: ${input.company.name}
About: ${input.company.summary ?? "Unknown"}
Likely roles: ${input.company.hiringRoles.join(", ") || "Unknown"}
Sending to: ${input.toAddress}
${input.memories?.length ? `Remembered about the sender (most relevant first):\n${input.memories.map((m) => `- ${m}`).join("\n")}` : ""}
${input.instructions ? `Extra instructions from the sender: ${input.instructions}` : ""}

Return {"subject": "...", "body": "..."}`);
}

export const mailVerdict = z.object({
  category: z.enum(["company_reply", "job_alert", "noise", "unknown"]),
  outcome: z.enum(["selected", "interview", "assessment", "rejected", "auto_ack", "info_request", "other"]).nullable(),
  confidence: z.number().min(0).max(1),
  reason: z.string().max(200),
});
export type MailVerdict = z.infer<typeof mailVerdict>;

export async function classifyMail(input: {
  from: string;
  subject: string;
  snippet: string;
  knownCompany: string | null;
  examples: { text: string; category: string; outcome: string | null }[];
}) {
  const shots = input.examples
    .map((e, i) => `Example ${i + 1} (labelled by the user): ${e.text}\n→ category=${e.category}, outcome=${e.outcome ?? "null"}`)
    .join("\n\n");
  return jsonCompletion(
    mailVerdict,
    `You sort a job seeker's email.
category: company_reply = a person or ATS at a company responding about the sender's application or outreach; job_alert = job board digests and recommendations; noise = marketing, newsletters, unrelated; unknown = can't tell.
outcome (only for company_reply, else null): selected (offer / you're through), interview (invite or scheduling), assessment (test / assignment), rejected (not moving forward), auto_ack (automatic receipt), info_request (they ask for CV, details), other.
Rejections are often polite ("we've decided to move forward with other candidates"): label them rejected.
The user's own corrected examples override your general judgement.`,
    `${shots ? `${shots}\n\n` : ""}Now classify:
From: ${input.from}${input.knownCompany ? ` (a company the sender contacted: ${input.knownCompany})` : ""}
Subject: ${input.subject}
Body start: ${input.snippet.slice(0, 1500)}

Return {"category": ..., "outcome": ... | null, "confidence": 0..1, "reason": "short"}`,
    400,
  );
}

export async function embed(text: string): Promise<number[] | null> {
  if (!aiEnabled()) return null;
  const res = await client().embeddings.create({ model: env().OPENAI_EMBEDDING_MODEL, input: text.slice(0, 6000) });
  return res.data[0]?.embedding ?? null;
}

export async function embedMany(texts: string[]): Promise<(number[] | null)[]> {
  if (!aiEnabled() || texts.length === 0) return texts.map(() => null);
  const res = await client().embeddings.create({ model: env().OPENAI_EMBEDDING_MODEL, input: texts.map((t) => t.slice(0, 2000)) });
  return texts.map((_, i) => res.data[i]?.embedding ?? null);
}

export const resumeProfile = z.object({
  // False when the document isn't a person's resume or CV; then nothing else is used.
  isResume: z.boolean().default(true),
  name: z.string().max(120).default(""),
  headline: z.string().max(160).default(""),
  targetRoles: z.string().max(300).default(""),
  signature: z.string().max(400).default(""),
  facts: z.array(z.string().min(4).max(240)).max(20).default([]),
});
export type ResumeProfile = z.infer<typeof resumeProfile>;

export async function profileFromResume(resumeText: string) {
  return jsonCompletion(
    resumeProfile,
    `You turn a resume into a job seeker's profile. Use only what the resume says. Never invent anything.
- isResume: true only if the text is one person's resume or CV. False for anything else: a job description, an offer letter, an invoice, notes, an article, a cover letter on its own, a blank template. When false, leave every other field empty.
- Leave a field empty ("" or []) when the resume doesn't state it. Don't guess roles, numbers, links or contact details.
- headline: one line, like "Final-year B.Tech CSE, React and Node.js, 2 internships". Under 120 characters.
- targetRoles: 2 to 4 roles this person fits, comma separated.
- signature: the full name, then the phone number on the next line, only if present in the resume. No email, no links.
- facts: 8 to 15 short, specific facts useful in a cold email (projects with numbers, internships, skills with context, awards, availability). Third person, no name, one fact each.`,
    `Resume:\n${resumeText.slice(0, 12000)}\n\nReturn {"isResume": true, "name": "...", "headline": "...", "targetRoles": "...", "signature": "...", "facts": ["..."]}`,
    1500,
  );
}

/**
 * True for OpenAI errors a retry can't fix: a bad key, a refused or malformed request.
 * Rate limits (429), timeouts (408), conflicts (409) and server errors stay retryable.
 */
export function isPermanentAiError(err: unknown): boolean {
  if (!(err instanceof OpenAI.APIError) || err.status === undefined) return false;
  return err.status >= 400 && err.status < 500 && ![408, 409, 429].includes(err.status);
}
