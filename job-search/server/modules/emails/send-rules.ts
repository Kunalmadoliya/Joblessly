// Sending rules that protect the user's Gmail from throttling and spam flags.
// Pure functions only (the clock and randomness are passed in), so they're unit tested.

export const SEND_RULES = {
  /** No address gets a second email from the same user within this many days (follow-ups excepted). */
  repeatDays: 30,
  /** At most this many outreach emails to one address in 30 days, across all users. */
  perContactCap: 5,
  perContactDays: 30,
  /** Automated sends wait a random gap between each other, in seconds. */
  gapSeconds: { min: 60, max: 240 },
  /** Automated sends don't go out between these hours, India time. */
  quietHours: { from: 22, to: 7 },
  /** Bounces among the last sends that pause automation, and for how long. */
  bounceWindow: 10,
  bouncesToPause: 2,
  pauseMs: 24 * 3600_000,
} as const;

export const OPT_OUT_FOOTER = "If this isn't relevant, reply 'no' and I won't email again.";

const IST_OFFSET_MS = 5.5 * 3600_000;
const istHour = (d: Date) => new Date(d.getTime() + IST_OFFSET_MS).getUTCHours();

export const inQuietHours = (d: Date) => {
  const h = istHour(d);
  return h >= SEND_RULES.quietHours.from || h < SEND_RULES.quietHours.to;
};

/** The same time if it's outside quiet hours, else the next 07:00 IST. Deferred, never dropped. */
export function nextSendWindow(d: Date): Date {
  if (!inQuietHours(d)) return d;
  const ist = new Date(d.getTime() + IST_OFFSET_MS);
  const day = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate());
  const sevenToday = day + SEND_RULES.quietHours.to * 3600_000 - IST_OFFSET_MS;
  return new Date(istHour(d) < SEND_RULES.quietHours.to ? sevenToday : sevenToday + 86_400_000);
}

/** A random gap between automated sends, from a number in [0, 1). */
export const randomGapSeconds = (rand: number) => {
  const { min, max } = SEND_RULES.gapSeconds;
  return Math.round(min + Math.min(Math.max(rand, 0), 0.999999) * (max - min));
};

const SHORTENERS = /(^|\/\/|\s)(www\.)?(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|ow\.ly|rebrand\.ly|cutt\.ly|shorturl\.at|buff\.ly|rb\.gy|tiny\.cc|t\.ly|bl\.ink|s\.id)\//i;
const LINK = /https?:\/\/[^\s<>"')]+|(?<![\w@./:-])(?:[a-z0-9-]+\.)+(?:com|in|me|dev|io|app|co|ai|org|net|tech|xyz|site|page|ly|gl|gd)(?:\/[^\s<>"')]*)?/gi;

/** Problems with an email body against the content rules; empty when it passes. */
export function checkContent(body: string): string[] {
  const problems: string[] = [];
  if (/<\s*(img|a|div|p|table|span|br|html|body|style|script)\b[^>]*>/i.test(body)) problems.push("Send plain text only: remove the HTML.");
  const links = (body.match(LINK) ?? []).filter((l) => !/@/.test(l));
  if (links.length > 1) problems.push("Use at most one link in an email: your portfolio.");
  if (SHORTENERS.test(` ${body}`)) problems.push("Don't use link shorteners. Paste the full link instead.");
  return problems;
}

/** The opt-out line code adds to automated sends and follow-ups (never left to the AI). */
export function withOptOutFooter(body: string): string {
  if (body.includes(OPT_OUT_FOOTER)) return body;
  return `${body.trimEnd()}\n\n${OPT_OUT_FOOTER}`;
}

/** A Gmail error that means "slow down" or "this account is restricted": automation must pause. */
export function isGmailThrottle(status: number, detail: string): boolean {
  if (status === 429) return true;
  return /rateLimitExceeded|userRateLimitExceeded|quotaExceeded|dailyLimitExceeded|Daily user sending limit|sending limit|suspended|disabled/i.test(detail);
}

/** Whether the last sends (newest first) bounced often enough to pause automation. */
export function shouldPauseForBounces(lastSends: { bounced: boolean }[]): boolean {
  return lastSends.slice(0, SEND_RULES.bounceWindow).filter((s) => s.bounced).length >= SEND_RULES.bouncesToPause;
}

export const normalizeAddress = (address: string) => address.trim().toLowerCase();
