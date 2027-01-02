import { mentionsCompany } from "./style-learn";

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
  { phrase: /\b(?:student|undergrad(?:uate)?|final[- ]year|pursuing)\b/i, say: "Don't describe the candidate as a student." },
  { phrase: /\b[bm]\.\s?(?:tech|e|sc|com)\b|\b[bm]tech\b|\bbca\b|\bmca\b|\bdegree\b|\bcollege\b/i, say: "Don't mention the degree or college." },
  { phrase: /\b(?:fresher|intern)\b(?!ship)/i, say: `Don't call the candidate an intern or a fresher; say "I have completed an internship at ...".` },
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

/** Short items can be checked word for word. Longer ones are left to the prompt. */
const neverTerms = (never = "") => never.split(/[,;\n]/).map((t) => t.trim()).filter((t) => t.length >= 3 && t.split(/\s+/).length <= 3);
const hasTerm = (text: string, term: string) => new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(text);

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
};

export const isStudentText = (text: string) => STUDENT.some((s) => s.phrase.test(text));

export function withoutStudentBits(text: string): string {
  return text
    .split(/\s*[,|;•·]\s*|\s+-\s+/)
    .filter((part) => part.trim() && !isStudentText(part))
    .join(", ")
    .trim();
}

const digitsOf = (s: string) => s.replace(/\D/g, "");
const SIGN_OFF = /^\s*(thank you|thanks|many thanks|regards|best regards|kind regards|warm regards|thanks and regards|yours sincerely|yours faithfully|sincerely|cheers|best)[,.]?\s*$/i;

const PHONE_LINE = /^[^\p{L}]*(?:(?:phone|mobile|mob|tel|call|ph)\b[^\p{L}]*)?\+?\d[\d\s()-]{7,}\d\s*$/iu;

/** How the email ends: the user's own signature, always with their exact name and phone. */
export function buildClosing(c: { signOff: string; defaultSignOff: string; signature: string; name: string; phone: string; keepStudent?: boolean }): string {
  const name = c.name.trim();
  const lines = c.signature.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const own = lines[0] && SIGN_OFF.test(lines[0]) ? lines.shift()! : "";
  const signOff = c.signOff.trim() || own || c.defaultSignOff;
  const rest = lines.filter((l) => !PHONE_LINE.test(l) && !name.toLowerCase().startsWith(l.toLowerCase()) && (c.keepStudent || !isStudentText(l)));
  return [/[,.]$/.test(signOff) ? signOff : `${signOff},`, name, c.phone.trim(), ...rest].filter(Boolean).join("\n");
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
  const body = `${lines.slice(0, end).join("\n").trimEnd()}\n\n${signature}`;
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
  for (const b of BANNED) if (b.phrase.test(text)) problems.push(b.say);
  if (!facts.internshipRole) for (const b of STUDENT) if (b.phrase.test(text)) problems.push(b.say);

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
