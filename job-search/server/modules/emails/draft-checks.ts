// Checks run on every AI draft before it's saved (code, not prompt). Pure, so unit tested.
// Each problem is written as an instruction, so it can go straight back to the model
// for the one retry a draft gets.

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

// Applied unless the target role is itself an internship: the candidate shouldn't read as a student.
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

/**
 * Whether a fact the model says it used comes from the inputs. Exact text passes; so does a
 * light paraphrase where at least 3 in 4 of its meaningful words appear in the inputs.
 */
// The labels of the draft's user message ("name:", "phone:", "experience (...):"). The model
// sometimes copies a fact with its label; the label isn't part of the fact.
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
/** internshipRole: the target role is an internship, so student wording is allowed. */
export type DraftFacts = { name: string; phone: string; inputs: string; internshipRole?: boolean };

/** Problems with a draft; empty when it passes. */
export function checkDraft(draft: DraftToCheck, facts: DraftFacts): string[] {
  const problems: string[] = [];
  const words = countWords(draft.body);
  if (words < BODY_WORDS.min || words > BODY_WORDS.max) {
    problems.push(`The body has ${words} words. Keep it between 70 and 110 words.`);
  }
  const subjectWords = countWords(draft.subject);
  if (subjectWords > SUBJECT_MAX_WORDS) problems.push(`The subject has ${subjectWords} words. Use at most ${SUBJECT_MAX_WORDS}.`);

  const text = `${draft.subject}\n${draft.body}`;
  for (const b of BANNED) if (b.phrase.test(text)) problems.push(b.say);
  if (!facts.internshipRole) for (const b of STUDENT) if (b.phrase.test(text)) problems.push(b.say);

  const links = draft.body.match(/https?:\/\/\S+/g) ?? [];
  if (links.length > 1) problems.push("Use at most one link: the portfolio.");

  const ungrounded = draft.used_facts.filter((f) => !factIsGrounded(f, facts.inputs));
  if (ungrounded.length) problems.push(`These facts are not in the inputs; use only provided facts: ${ungrounded.map((f) => `"${f}"`).join(", ")}.`);

  if (facts.name.trim() && !draft.body.includes(facts.name.trim())) {
    problems.push(`Sign off with the candidate's name exactly as given: ${facts.name.trim()}.`);
  }
  if (facts.phone.trim() && !draft.body.includes(facts.phone.trim())) {
    problems.push(`Put the phone number in the sign-off exactly as given: ${facts.phone.trim()}.`);
  }
  return problems;
}
