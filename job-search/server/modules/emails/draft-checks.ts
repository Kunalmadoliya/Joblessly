export const BODY_WORDS = { min: 60, max: 120 } as const;
export const SUBJECT_MAX_WORDS = 8;

const BANNED: { phrase: RegExp; say: string }[] = [
  { phrase: /i hope (this|my) (e-?mail|message) finds you well/i, say: `Remove "I hope this email finds you well".` },
  { phrase: /i am writing to express my interest/i, say: `Remove "I am writing to express my interest".` },
  { phrase: /esteemed/i, say: `Don't use the word "esteemed".` },
  { phrase: /passionate/i, say: `Don't use the word "passionate".` },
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

export type DraftToCheck = { subject: string; body: string; used_facts: string[] };
export type DraftFacts = { name: string; phone: string; inputs: string; internshipRole?: boolean };

export const isStudentText = (text: string) => STUDENT.some((s) => s.phrase.test(text));

export function withoutStudentBits(text: string): string {
  return text
    .split(/\s*[,|;•·]\s*|\s+-\s+/)
    .filter((part) => part.trim() && !isStudentText(part))
    .join(", ")
    .trim();
}

const digitsOf = (s: string) => s.replace(/\D/g, "");
const SIGN_OFF = /^\s*(thank you|thanks|many thanks|regards|best regards|kind regards|warm regards|thanks and regards|sincerely|best)[,.]?\s*$/i;

export function repairDraft(draft: { subject: string; body: string }, name: string, phone: string) {
  const lines = draft.body.replace(/!/g, ".").replace(/\.{2,}/g, ".").split("\n");
  let end = lines.length;
  for (let i = lines.length - 1; i >= Math.max(0, lines.length - 6); i--) {
    if (SIGN_OFF.test(lines[i])) {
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
  const signature = ["Thank you,", name.trim(), phone.trim()].filter(Boolean).join("\n");
  const body = `${lines.slice(0, end).join("\n").trimEnd()}\n\n${signature}`;
  return { subject: draft.subject.replace(/!/g, "").trim(), body };
}

export function checkDraft(draft: DraftToCheck, facts: DraftFacts, opts: { lenient?: boolean } = {}): string[] {
  const problems: string[] = [];
  const words = countWords(draft.body);
  const min = opts.lenient ? BODY_WORDS.min - 15 : BODY_WORDS.min;
  const max = opts.lenient ? BODY_WORDS.max + 30 : BODY_WORDS.max;
  if (words < min || words > max) {
    problems.push(`The body has ${words} words. Keep it between 70 and 120 words.`);
  }
  const subjectWords = countWords(draft.subject);
  if (subjectWords > SUBJECT_MAX_WORDS) problems.push(`The subject has ${subjectWords} words. Use at most ${SUBJECT_MAX_WORDS}.`);

  const text = `${draft.subject}\n${draft.body}`;
  for (const b of BANNED) if (b.phrase.test(text)) problems.push(b.say);
  if (!facts.internshipRole) for (const b of STUDENT) if (b.phrase.test(text)) problems.push(b.say);

  const links = draft.body.match(/https?:\/\/\S+/g) ?? [];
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
