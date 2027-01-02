export const STUDENT_TEXT = {
  status: /\b(?:student|undergrad(?:uate)?|final[- ]year|pursuing)\b/i,
  degree: /\b[bm]\.\s?(?:tech|e|sc|com)\b|\b[bm]tech\b|\bbca\b|\bmca\b|\bdegree\b|\bcollege\b/i,
  title: /\b(?:fresher|intern)\b(?!ship)/i,
};
export const isStudentText = (text: string) => Object.values(STUDENT_TEXT).some((s) => s.test(text));

export const SIGN_OFF = /^\s*(thank you|thanks|many thanks|regards|best regards|kind regards|warm regards|thanks and regards|yours sincerely|yours faithfully|sincerely|cheers|best)[,.]?\s*$/i;
const PHONE_LINE = /^[^\p{L}]*(?:(?:phone|mobile|mob|tel|call|ph)\b[^\p{L}]*)?\+?\d[\d\s()-]{7,}\d\s*$/iu;
const NAME = /^\p{L}[\p{L}.'’-]*(?: \p{L}[\p{L}.'’-]*){1,3}$/u;
/** "Kunal Madoliya | Developer" is a name, then something else. */
const PARTS = /\s*[|,;•·]\s*|\s+[-–—]\s+/;

const tidy = (s: string) => s.trim().replace(/\s+/g, " ");
const words = (s: string) => tidy(s).toLowerCase().split(" ").filter(Boolean);
const signatureLines = (signature: string) => signature.split(/\r?\n/).map(tidy).filter(Boolean);

/** Google sign-in often gives only a first name. The surname may be in the email sign-off the user wrote. */
export function fullName(accountName: string, signature: string): string {
  const name = tidy(accountName);
  if (words(name).length !== 1) return name;
  const longer = signatureLines(signature)
    .map((l) => l.split(PARTS)[0])
    .find((l) => NAME.test(l) && words(l)[0] === name.toLowerCase());
  return longer ?? name;
}

/** What is left of a signature line once the name is taken out. */
function withoutName(line: string, name: string): string {
  const own = words(name);
  if (!own.length) return line;
  const [first, ...rest] = line.split(PARTS);
  const said = words(first);
  const isName = said.every((w) => own.includes(w)) || (NAME.test(first) && own.every((w, i) => said[i] === w) && said.length === own.length + 1);
  return isName ? rest.join(", ") : line;
}

/** How the email ends: sign-off, full name once, phone, then whatever else the user added. */
export function buildClosing(c: { signOff: string; defaultSignOff: string; signature: string; name: string; phone: string; keepStudent?: boolean }): string {
  const name = tidy(c.name);
  const lines = signatureLines(c.signature);
  const own = lines[0] && SIGN_OFF.test(lines[0]) ? lines.shift()! : "";
  const signOff = c.signOff.trim() || own || c.defaultSignOff;
  const rest = extraLines(lines, name).filter((l) => c.keepStudent || !isStudentText(l));
  return [/[,.]$/.test(signOff) ? signOff : `${signOff},`, name, c.phone.trim(), ...rest].filter(Boolean).join("\n");
}

const extraLines = (lines: string[], name: string) => lines.filter((l) => !PHONE_LINE.test(l)).map((l) => withoutName(l, name)).filter(Boolean);

/** The part of a saved sign-off that isn't the name, the phone or the "Thank you" line. */
export const extraSignature = (signature: string, name: string) => extraLines(signatureLines(signature).filter((l) => !SIGN_OFF.test(l)), name).join("\n");
