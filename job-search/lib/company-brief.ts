type Brief = { summary: string | null; industry: string | null; sizeHint: string | null; hiringRoles: string[] };

const UNKNOWN = /^\s*(not stated|unknown|n\/a|none)?\.?\s*$/i;
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// "Pvt. Ltd.", "Inc. at" and "U.S." don't end a sentence.
const SENTENCE_END = /(?<!\b(?:Pvt|Ltd|Inc|Co|Corp|St|Rd|Dr|Mr|Ms|Mrs|No|vs|e\.g|i\.e|U\.S|U\.K)\.)(?<=[.!?])\s+(?=[A-Z0-9])/;
/** "The site does not state company headcount." tells the reader nothing. */
const saysNothing = (s: string) => s.length < 110 && /\b(not (?:clearly |explicitly )?stated|(?:does|do) not (?:state|say|list|mention)|doesn[’']t (?:state|say|list|mention))\b/i.test(s);

const singular = (role: string) => role.replace(/ roles?$/i, "").replace(/(er|or|ist|ant|ian|ect|onal|ilot)s$/i, "$1");

/** Splits the stored brief into the parts the About card shows, leaving out everything the site didn't say. */
export function readBrief({ summary, industry, sizeHint, hiringRoles }: Brief) {
  const all = (summary ?? "").replace(/\s+/g, " ").trim().split(SENTENCE_END).filter(Boolean);
  const useful = all.filter((s) => !saysNothing(s));
  const [lead = "", ...rest] = useful.length ? useful : all;
  const tags = (industry ?? "").split(/\s+\/\s+|,\s*(?:and\s+)?/).filter((t) => !UNKNOWN.test(t)).map((t) => capital(t.trim()));
  const roles = [...new Set(hiringRoles.filter((r) => !UNKNOWN.test(r)).map((r) => capital(singular(r.trim()))))];
  return { lead, rest: rest.join(" "), tags, size: sizeHint && !UNKNOWN.test(sizeHint) ? sizeHint : null, roles };
}

// Words that many unrelated roles share, so they never make a match on their own.
const COMMON = new Set("engineer engineering developer manager management specialist consultant analyst associate executive assistant lead senior junior staff intern head officer coordinator professional technical representative trainee fresher and for the with team role".split(" "));
const words = (s: string) => s.toLowerCase().replace(/front[\s-]end/g, "frontend").replace(/back[\s-]end/g, "backend").replace(/full[\s-]stack/g, "fullstack").split(/[^a-z0-9+#]+/).filter((w) => w.length > 1 && !COMMON.has(w)).map((w) => (w.length > 4 ? w.replace(/s$/, "") : w));

/** True when a role shares a telling word with the roles the person wants. */
export function fitsRoles(role: string, wanted: string) {
  const want = new Set(words(wanted));
  return words(role).some((w) => want.has(w));
}
