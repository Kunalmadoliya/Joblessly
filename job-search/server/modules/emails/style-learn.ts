
export type SentSample = { id: string; body: string; aiBody: string | null; companyId: string | null; companyName: string | null };

const LEGAL = /[\s,]+(?:private|pvt|limited|ltd|inc|llp|llc|corp|corporation|co|gmbh)\b\.?/gi;
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "Acme Labs Pvt. Ltd." is also written "Acme Labs". Longest first, so the full name is matched before the short one. */
export function companyNames(name: string): string[] {
  const full = name.trim();
  const core = full.replace(LEGAL, "").trim();
  return [...new Set([full, core])].filter((n) => n.length >= 3).sort((a, b) => b.length - a.length);
}

const wordMatch = (name: string, flags: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(name)}(?![\\p{L}\\p{N}])`, flags);

/** Case matters here: a company called "Scale" should not ban the word "scale". */
export const mentionsCompany = (text: string, name: string) => companyNames(name).some((n) => wordMatch(n, "u").test(text));

/** An AI draft sent as it was says nothing about the sender, so only emails they changed or wrote themselves count. */
export function isOwnWriting(email: SentSample): boolean {
  if (email.companyId === null) return email.body.split(/\s+/).length >= 25;
  if (!email.aiBody) return false;
  const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const before = new Set(words(email.aiBody));
  const after = words(email.body);
  const added = after.filter((w) => !before.has(w)).length;
  const size = words(email.aiBody).length || 1;
  return added / (after.length || 1) >= 0.08 || Math.abs(after.length - size) / size >= 0.15;
}

/** Takes out who an email was for, so only the way it is written is left. */
export function maskEmail(text: string, companies: string[], ownName: string): string {
  let out = text
    .replace(/https?:\/\/\S+|www\.\S+/gi, "[link]")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[email]")
    .replace(/\+?\d[\d\s()-]{7,}\d/g, "[phone]");
  for (const n of companies.flatMap(companyNames)) out = out.replace(wordMatch(n, "giu"), "[company]");
  if (ownName.trim()) out = out.replace(wordMatch(ownName.trim(), "giu"), "[my name]");
  return out.replace(/^(\s*(?:hi|hello|hey|dear)\s+)(?!sir|ma'?am|madam|team|hiring|there|all|everyone)[^,\n]{2,40}/i, "$1[name]");
}

const PLAIN = new Set(
  "i i'm i'd i've i'll hi hello hey dear respected good morning afternoon sir ma'am madam team hiring manager thanks thank you best kind warm regards sincerely yours cheers english hindi hinglish indian".split(" "),
);
const MASK = /\[(?:my name|name|company|email|phone|link)\]/gi;

/** Drops any note that carries a detail from the emails: a number, a link, or a name. */
export function cleanNotes(notes: string[], sources: string[], companies: string[]): string[] {
  const names = new Set(sources.flatMap((s) => s.match(/\p{Lu}[\p{L}'’]+/gu) ?? []).map((w) => w.toLowerCase().replace(/’/g, "'")).filter((w) => !PLAIN.has(w)));
  return notes
    .map((n) => n.trim())
    .filter((n) => {
      if (!n || /https?:|www\.|@|\d{4,}/.test(n) || companies.some((c) => companyNames(c).some((x) => wordMatch(x, "iu").test(n)))) return false;
      const capitals = n.replace(MASK, "").split(/\s+/).slice(1).flatMap((w) => w.match(/\p{Lu}[\p{L}'’]+/gu) ?? []);
      return !capitals.some((w) => names.has(w.toLowerCase().replace(/’/g, "'")));
    })
    .slice(0, 6);
}
