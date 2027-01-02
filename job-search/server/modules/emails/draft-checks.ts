import { isStudentText, SIGN_OFF, STUDENT_TEXT } from "@/lib/email-closing";
import { mentionsCompany } from "./style-learn";

export { buildClosing, isStudentText } from "@/lib/email-closing";

/** What the prompt asks for. The check allows 10 words less. */
export const BODY_WORDS = { min: 70, max: 120 } as const;
export const SUBJECT_MAX_WORDS = 8;

const BANNED: { phrase: RegExp; say: string }[] = [
  { phrase: /i hope (this|my) (e-?mail|message) finds you well/i, say: `Remove "I hope this email finds you well".` },
  { phrase: /i am writing to express my interest/i, say: `Remove "I am writing to express my interest".` },
  { phrase: /esteemed/i, say: `Don't use the word "esteemed".` },
  { phrase: /passionate/i, say: `Don't use the word "passionate".` },
  { phrase: /\[(?:my |your |recipient |company )?(?:name|company|role|email|phone|link)\]/i, say: "Remove the placeholder in square brackets." },
  { phrase: /!/, say: "Remove every exclamation mark." },
  {
    phrase: /\b(?:i am|i'm) (?:currently )?(?:working|employed) (?:at|with)\b|\bcurrently (?:work|working|employed)\b|\bmy current (?:role|job|company)\b/i,
    say: "Describe experience as completed, in the past tense. Don't say the candidate is working anywhere now.",
  },
];

const STUDENT: { phrase: RegExp; say: string }[] = [
  { phrase: STUDENT_TEXT.status, say: "Don't describe the candidate as a student." },
  { phrase: STUDENT_TEXT.degree, say: "Don't mention the degree or college." },
  { phrase: STUDENT_TEXT.title, say: `Don't call the candidate an intern or a fresher; say "I have completed an internship at ...".` },
];

const NUMBER_WORDS: Record<string, string> = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };

export const countWords = (text: string) => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

const normalize = (text: string) =>
  text
    .toLowerCase()
    .replace(/https?:\/\//g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => NUMBER_WORDS[w] ?? w);

const INPUT_LABEL =
  /^\s*(?:name|headline|location|experience[^:]*|current_role|top_projects|skills|portfolio|phone|candidate_type|preferred_area|what_they_do|target_role|job_posting|recipient_name|resume_attached|language|sender_notes)\s*:\s*/i;

export function factIsGrounded(fact: string, inputs: string): boolean {
  const factWords = normalize(fact.replace(INPUT_LABEL, ""));
  if (factWords.length === 0) return true;
  const inputWords = normalize(inputs);
  if (` ${inputWords.join(" ")} `.includes(` ${factWords.join(" ")} `)) return true;
  const have = new Set(inputWords);
  const meaningful = factWords.filter((w) => w.length >= 3 || /\d/.test(w));
  if (meaningful.length === 0) return true;
  return meaningful.filter((w) => have.has(w)).length / meaningful.length >= 0.75;
}

const FILLER = new Set("that this have with from into over your their they them were been also more than when which where about while some very just work worked working".split(" "));
const ENGLISH = /\b(?:the|an?|and|in|of|for|with|to|my|i|is|was|have|at|on|by)\b/i;

/** How much of a fact the text says, allowing for small changes in wording ("won" a prize, "winner" of it). */
function overlap(fact: string, text: string): number {
  const stem = (w: string) => w.slice(0, 5);
  const meaningful = [...new Set(normalize(fact.replace(INPUT_LABEL, "")).filter((w) => (w.length >= 4 && !FILLER.has(w)) || /\d/.test(w)).map(stem))];
  if (meaningful.length === 0) return 1;
  const said = new Set(normalize(text).map(stem));
  return meaningful.filter((w) => said.has(w)).length / meaningful.length;
}

/** A fact written in Hindi or Hinglish comes out translated, so there we take the model's word that it used it. */
export function factIsSaid(fact: string, text: string, claimed: string[] = []): boolean {
  const share = overlap(fact, text);
  if (share >= 0.5) return true;
  return (share >= 0.25 || !ENGLISH.test(fact)) && claimed.some((c) => overlap(fact, c) >= 0.8);
}

const STARTS_WITH_VERB = /^(won|built|led|made|ran|wrote|got|did|grew|taught|sold|cut|can|have|has|speaks?|knows?|\w+ed)\b/i;
const FIRST_PERSON: Record<string, string> = { has: "have", speaks: "speak", knows: "know" };

/** People note facts without "I" ("Won a hackathon"), and AI sometimes copies them as they are. This makes them full sentences. */
export function withSubjects(text: string, facts: string[]): string {
  const start = (s: string) => s.trim().toLowerCase().split(/\s+/).slice(0, 3).join(" ");
  const noted = new Set(facts.filter((f) => STARTS_WITH_VERB.test(f.trim())).map(start));
  if (!noted.size) return text;
  return text
    .split(/((?<=[.?:])[ \t]+|\n+)/)
    .map((part) => (noted.has(start(part)) ? part.replace(/^\w+/, (verb) => `I ${FIRST_PERSON[verb.toLowerCase()] ?? verb.toLowerCase()}`) : part))
    .join("");
}

/** Short items can be checked word for word. Longer ones are left to the prompt. */
export const neverTerms = (never = "") => never.split(/[,;\n]/).map((t) => t.trim()).filter((t) => t.length >= 3 && t.split(/\s+/).length <= 3);
export const hasTerm = (text: string, term: string) => new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(text);

export type DraftToCheck = { subject: string; body: string; used_facts: string[] };
export type DraftFacts = {
  name: string;
  phone: string;
  inputs: string;
  internshipRole?: boolean;
  words?: { min: number; max: number };
  closing?: string;
  never?: string;
  /** Companies from the emails the style was learned from. They must not show up here. */
  otherCompanies?: string[];
  /** Facts the user picked for this email. */
  mustInclude?: string[];
  /** The user's own words for this email. What they ask for themselves is not held against the draft. */
  asked?: string;
};

export function withoutStudentBits(text: string): string {
  return text
    .split(/\s*[,|;•·]\s*|\s+-\s+/)
    .filter((part) => part.trim() && !isStudentText(part))
    .join(", ")
    .trim();
}

const digitsOf = (s: string) => s.replace(/\D/g, "");
/** "I'm Kunal, a developer" becomes "I'm Kunal Madoliya, a developer". */
function introduceInFull(text: string, name: string): string {
  const [first, ...rest] = name.trim().split(/\s+/);
  if (!rest.length) return text;
  const safe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`\\b(I'm|I am|my name is|this is) ${safe(first)}(?![\\p{L}'])(?! ${safe(rest[0])})`, "iu"), (_, lead: string) => `${lead} ${name.trim()}`);
}

export function repairDraft(draft: { subject: string; body: string }, name: string, phone: string, closing?: string) {
  const lines = draft.body.replace(/’/g, "'").replace(/!/g, ".").replace(/\.{2,}/g, ".").split("\n");
  const signature = closing ?? ["Thank you,", name.trim(), phone.trim()].filter(Boolean).join("\n");
  const opener = signature.split("\n")[0].toLowerCase();
  let end = lines.length;
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 9); i--) {
    if (SIGN_OFF.test(lines[i]) || lines[i].trim().toLowerCase() === opener) {
      end = i;
      break;
    }
  }
  if (end === lines.length) {
    const phoneDigits = digitsOf(phone);
    while (end > 0) {
      const l = lines[end - 1].trim();
      const isName = name.trim() && l.toLowerCase() === name.trim().toLowerCase();
      const isPhone = phoneDigits.length >= 7 && digitsOf(l).endsWith(phoneDigits.slice(-10)) && l.replace(/[\d\s+()-]/g, "") === "";
      if (l === "" || isName || isPhone) end--;
      else break;
    }
  }
  const body = `${introduceInFull(lines.slice(0, end).join("\n").trimEnd(), name)}\n\n${signature}`;
  return { subject: draft.subject.replace(/!/g, "").trim(), body };
}

export function checkDraft(draft: DraftToCheck, facts: DraftFacts, opts: { lenient?: boolean } = {}): string[] {
  const problems: string[] = [];
  const range = facts.words ?? BODY_WORDS;
  // The signature is the user's own text, so the writing rules don't apply to it.
  const written = facts.closing && draft.body.endsWith(facts.closing) ? draft.body.slice(0, -facts.closing.length) : draft.body;
  const words = countWords(written);
  const min = range.min - (opts.lenient ? 25 : 10);
  const max = opts.lenient ? Math.round(range.max * 1.25) : range.max;
  if (words < min || words > max) {
    problems.push(`The body has ${words} words. Keep it between ${range.min} and ${range.max} words.`);
  }
  const subjectWords = countWords(draft.subject);
  if (subjectWords > SUBJECT_MAX_WORDS) problems.push(`The subject has ${subjectWords} words. Use at most ${SUBJECT_MAX_WORDS}.`);

  const text = `${draft.subject}\n${written}`;
  const broken = (b: { phrase: RegExp }) => b.phrase.test(text) && !b.phrase.test(facts.asked ?? "");
  for (const b of BANNED) if (broken(b)) problems.push(b.say);
  if (!facts.internshipRole) for (const b of STUDENT) if (broken(b)) problems.push(b.say);

  // On the last try a draft without one of them still goes to the user, who is told which one is missing.
  const unsaid = (facts.mustInclude ?? []).filter((f) => !factIsSaid(f, written, draft.used_facts));
  if (unsaid.length && !opts.lenient) problems.push(`Work these facts into the body, they are in MUST_INCLUDE: ${unsaid.map((f) => `"${f}"`).join(", ")}.`);

  for (const term of neverTerms(facts.never)) if (hasTerm(text, term)) problems.push(`The candidate asked never to mention "${term}". Remove it.`);
  for (const company of facts.otherCompanies ?? []) {
    if (mentionsCompany(text, company) && !mentionsCompany(facts.inputs, company)) problems.push(`Remove "${company}". This email is for a different company.`);
  }

  const links = written.match(/https?:\/\/\S+/g) ?? [];
  if (links.length > 1) problems.push("Use at most one link: the portfolio.");

  const ungrounded = draft.used_facts.filter((f) => !factIsGrounded(f, facts.inputs));
  if (ungrounded.length && !opts.lenient) problems.push(`These facts are not in the inputs; use only provided facts: ${ungrounded.map((f) => `"${f}"`).join(", ")}.`);

  if (facts.name.trim() && !draft.body.includes(facts.name.trim())) {
    problems.push(`Sign off with the candidate's name exactly as given: ${facts.name.trim()}.`);
  }
  const phoneDigits = digitsOf(facts.phone);
  if (phoneDigits.length >= 7 && !digitsOf(draft.body).includes(phoneDigits)) {
    problems.push(`Put the phone number in the sign-off exactly as given: ${facts.phone.trim()}.`);
  }
  return problems;
}
