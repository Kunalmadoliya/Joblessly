import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { isShareableContact, maskContact, maskEmail, maskPhone, roleLabelFor, roleMailboxLabel, teaserCopy } from "@/server/modules/directory/directory-rules";

describe("masking", () => {
  it("masks emails like h***@n*******.com", () => {
    expect(maskEmail("hr@northwind.com")).toBe("h***@n********.com");
    expect(maskEmail("careers@acme.co.in")).toBe("c******@a******.in");
    expect(maskEmail("hr@northwind.com")).not.toContain("northwind");
  });
  it("masks phones like +91 98••• ••••1", () => {
    expect(maskPhone("+91 98765 43211")).toBe("+91 98••• ••••1");
    expect(maskPhone("09876543211")).toBe("+0 98••• ••••1");
    expect(maskPhone("98765 43211")).toBe("98••• ••••1");
    expect(maskPhone("12345")).toBe("••••••");
  });
  it("never returns the real value", () => {
    for (const v of ["hr@northwind.com", "jobs@contoso.in"]) expect(maskContact("email", v)).not.toBe(v);
    expect(maskContact("phone", "+91 98765 43211").replace(/\D/g, "")).toBe("91981");
  });
});

describe("what may be shared", () => {
  const base = { kind: "email" as const, source: "crawled" as const, sourceUrl: "https://acme.in/contact", status: "active" as const };
  it("shares role mailboxes on the company's domain", () => {
    expect(isShareableContact({ ...base, value: "hr@acme.in", source: "pattern", sourceUrl: null }, "acme.in")).toBe(true);
    expect(isShareableContact({ ...base, value: "careers@acme.in" }, "acme.in")).toBe(true);
  });
  it("shares addresses listed on the company's own site", () => {
    expect(isShareableContact({ ...base, value: "priya@acme.in" }, "acme.in")).toBe(true);
    expect(isShareableContact({ ...base, kind: "phone", value: "+91 98765 43211" }, "acme.in")).toBe(true);
  });
  it("never shares imports, manual entries, other sites or other domains", () => {
    expect(isShareableContact({ ...base, value: "hr@acme.in", source: "import" }, "acme.in")).toBe(false);
    expect(isShareableContact({ ...base, value: "hr@acme.in", source: "manual" }, "acme.in")).toBe(false);
    expect(isShareableContact({ ...base, value: "priya@acme.in", source: "web", sourceUrl: "https://naukri.com/x" }, "acme.in")).toBe(false);
    expect(isShareableContact({ ...base, value: "acme.hr@gmail.com" }, "acme.in")).toBe(false);
    expect(isShareableContact({ ...base, kind: "phone", value: "+91 98765 43211", source: "web", sourceUrl: "https://justdial.com/acme" }, "acme.in")).toBe(false);
    expect(isShareableContact({ ...base, value: "sales@acme.in", source: "pattern", sourceUrl: null }, "acme.in")).toBe(false);
  });
  it("never shares stale or removed contacts", () => {
    expect(isShareableContact({ ...base, value: "hr@acme.in", status: "stale" }, "acme.in")).toBe(false);
    expect(isShareableContact({ ...base, value: "hr@acme.in", status: "removed" }, "acme.in")).toBe(false);
  });
  it("labels roles", () => {
    expect(roleMailboxLabel("HR@acme.in")).toBe("HR");
    expect(roleMailboxLabel("talent@acme.in")).toBe("Recruitment");
    expect(roleMailboxLabel("priya@acme.in")).toBeNull();
    expect(roleLabelFor("phone", "+91", "HR desk")).toBe("HR phone");
    expect(roleLabelFor("email", "priya@acme.in", null)).toBe("Listed on site");
  });
});

describe("teaser copy", () => {
  it("uses only the real numbers given", () => {
    const lines = teaserCopy({ contacts: 14, companies: 6, plan: "free", siteLeft: 7 });
    expect(lines[0]).toBe("14 HR contacts found for your profile. Upgrade to Pro to see them.");
    expect(lines.join(" ")).not.toMatch(/hired|students|left in|hurry|only \d+ (hours|minutes)/i);
    expect(lines).toHaveLength(2);
    expect(teaserCopy({ contacts: 5, companies: 5, plan: "free", siteLeft: 1 })).toHaveLength(3);
  });
});

// Google's Limited Use rule: nothing read from a mailbox may reach the shared directory.
// Modules that read Gmail must not import the directory writers or write companies/contacts.
describe("no Gmail-derived data in the directory", () => {
  const root = join(__dirname, "../..");
  const GMAIL_READERS = ["server/modules/inbox", "server/modules/replies", "server/modules/autopilot", "server/modules/gmail", "server/inngest/functions/inbox-sync.ts", "server/inngest/functions/autopilot.ts"];
  const FORBIDDEN = [
    /directory\.repository/,
    /directory\.service/,
    /\bsaveContacts\b/,
    /\bupsertCompanyByDomain\b/,
    /\bsetCompanySummary\b/,
    /\brecordSendFailure\b/,
    /insert\(\s*(contacts|companies|directory\w*)\s*\)/,
    /update\(\s*(contacts|companies|directory\w*)\s*\)/,
    /insert into (contacts|companies|directory_\w+)/i,
    /update (contacts|companies|directory_\w+)\b/i,
  ];
  const files = (p: string): string[] => {
    const full = join(root, p);
    if (statSync(full).isFile()) return [full];
    return readdirSync(full).flatMap((f) => files(join(p, f)));
  };
  it.each(GMAIL_READERS.flatMap(files).map((f) => [relative(root, f)]))("%s doesn't write to the directory", (file) => {
    const src = readFileSync(join(root, file), "utf8");
    for (const re of FORBIDDEN) expect(src, `${file} matches ${re}`).not.toMatch(re);
  });
});
