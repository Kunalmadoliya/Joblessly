export const DIRECTORY = {
  minUsers: 3,
  underContacted: 3,
  teaserMinMatches: 5,
  teaserMaxCards: 3,
  staleAfter: 2,
  reverifyAfterDays: 60,
} as const;

const ROLE_LABELS: [RegExp, string][] = [
  [/^(hr|humanresources|human\.resources|hrd|hrteam|hr\.team)$/, "HR"],
  [/^(careers?|career\.info)$/, "Careers"],
  [/^jobs?$/, "Jobs"],
  [/^(recruit(ment|ing|er|ers)?|hiring|talent|talentacquisition|ta|people)$/, "Recruitment"],
  [/^(info|contact|hello|enquiry|enquiries|inquiry|office|admin|support)$/, "General"],
];

export function roleMailboxLabel(email: string): string | null {
  const local = email.toLowerCase().split("@")[0] ?? "";
  return ROLE_LABELS.find(([re]) => re.test(local))?.[1] ?? null;
}

export function roleLabelFor(kind: "email" | "phone", value: string, label: string | null): string {
  if (kind === "email") return roleMailboxLabel(value) ?? "Listed on site";
  const l = (label ?? "").toLowerCase();
  if (/hr|recruit|career|hiring|talent/.test(l)) return "HR phone";
  return "Office phone";
}

const hostOf = (url: string | null) => {
  try {
    return url ? new URL(url).hostname.toLowerCase().replace(/^www\./, "") : null;
  } catch {
    return null;
  }
};

export type ShareCheck = {
  kind: "email" | "phone";
  value: string;
  source: "crawled" | "pattern" | "import" | "manual" | "web";
  sourceUrl: string | null;
  status: "active" | "stale" | "removed";
};

export function isShareableContact(c: ShareCheck, companyDomain: string): boolean {
  if (c.status !== "active") return false;
  if (c.source === "import" || c.source === "manual") return false;
  const domain = companyDomain.toLowerCase();
  if (c.kind === "email") {
    const emailDomain = c.value.toLowerCase().split("@")[1] ?? "";
    const ownDomain = emailDomain === domain || emailDomain.endsWith(`.${domain}`);
    if (!ownDomain) return false;
    if (roleMailboxLabel(c.value)) return true;
  }
  if (c.source === "pattern") return c.kind === "email" && Boolean(roleMailboxLabel(c.value));
  const host = hostOf(c.sourceUrl);
  return Boolean(host && (host === domain || host.endsWith(`.${domain}`)));
}

export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.toLowerCase().split("@");
  const dot = domain.lastIndexOf(".");
  const name = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : "";
  const stars = (s: string) => `${s.charAt(0)}${"*".repeat(Math.max(3, s.length - 1))}`;
  return `${stars(local)}@${stars(name)}${tld}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const local = digits.length > 10 ? digits.slice(-10) : digits;
  const cc = digits.length > 10 ? `+${digits.slice(0, digits.length - 10)} ` : phone.trim().startsWith("+") ? "+" : "";
  if (local.length < 6) return `${cc}••••••`;
  return `${cc}${local.slice(0, 2)}••• ••••${local.slice(-1)}`;
}

export const maskContact = (kind: "email" | "phone", value: string) => (kind === "email" ? maskEmail(value) : maskPhone(value));

export function teaserCopy(input: { contacts: number; companies: number; plan: string; siteLeft: number | null }) {
  const lines = [`${input.contacts} HR contacts found for your profile. Upgrade to Pro to see them.`, `These ${input.companies} companies match your skills. Unlock their HR emails and phone numbers.`];
  if (input.siteLeft !== null && input.siteLeft <= 2) lines.push("Your free credits are almost used. Pro gives you 80 company searches a month.");
  return lines;
}
