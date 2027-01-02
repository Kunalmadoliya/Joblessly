const CODE = /^\+(1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|\d{3})(\d+)$/;
/** City codes with two digits. Mobiles can start with 79 and 80 too, so only the ranges landlines use count there. */
const INDIAN_METRO = /^(?:11|20|22|33|40|44|79[246]|80[2346])/;
const indianParts = (n: string) => (INDIAN_METRO.test(n) ? [2, 4, 4] : /^[6-9]/.test(n) ? [5, 5] : [3, 3, 4]);

/** What kind of line it is, when the number shows it. */
export function phoneKind(e164: string): "mobile" | "office line" | "toll-free" | null {
  if (/^\+91(?:1800|1860)/.test(e164) || /^\+1(?:800|833|844|855|866|877|888)/.test(e164)) return "toll-free";
  if (!e164.startsWith("+91")) return null;
  return /^[6-9]\d{9}$/.test(e164.slice(3)) && !INDIAN_METRO.test(e164.slice(3)) ? "mobile" : "office line";
}

/** How many digits to put in each group, by how long the number is. */
const GROUPS: Record<number, number[]> = { 7: [3, 4], 8: [4, 4], 9: [3, 3, 3], 10: [3, 3, 4], 11: [3, 4, 4], 12: [4, 4, 4] };

export function timeAgo(iso: string | Date) {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  const s = Math.round((Date.now() - d.getTime()) / 1000);
  if (s < 45) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const days = Math.round(h / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

export function timeUntil(iso: string) {
  const m = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (m <= 0) return "now";
  if (m < 60) return `in ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `in ${h} h`;
  return new Date(iso).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" });
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

export function shortDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Spaces a saved number so it is easy to read and dial. The full phone library is 30 KB, so it stays on the server. */
export function formatPhone(e164: string) {
  const m = CODE.exec(e164);
  if (!m) return e164;
  const [, code, rest] = m;
  const groups = code === "91" && rest.length === 10 ? indianParts(rest) : (GROUPS[rest.length] ?? [rest.length]);
  const parts = [`+${code}`];
  let at = 0;
  for (const g of groups) parts.push(rest.slice(at, (at += g)));
  return parts.join(" ");
}


export function minutesUntilTomorrow10() {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 3600_000);
  ist.setUTCDate(ist.getUTCDate() + 1);
  ist.setUTCHours(10, 0, 0, 0);
  return Math.round((ist.getTime() - 5.5 * 3600_000 - now.getTime()) / 60_000);
}

export const CALLBACK_CHOICES = [
  { label: "In 15 min", minutes: () => 15 },
  { label: "In 1 hour", minutes: () => 60 },
  { label: "In 3 hours", minutes: () => 180 },
  { label: "Tomorrow, 10 am", minutes: minutesUntilTomorrow10 },
];

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export const decodeEntities = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** "1 phone, 2 emails". Leaves out what a company doesn't have. */
export const contactCount = (c: { phones: number; emails: number }) => [c.phones ? plural(c.phones, "phone") : "", c.emails ? plural(c.emails, "email") : ""].filter(Boolean).join(", ") || "No contacts yet";
