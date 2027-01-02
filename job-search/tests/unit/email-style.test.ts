import { describe, expect, it } from "vitest";
import { planPoints, PLANS } from "@/lib/billing/plans";
import { EMAIL_TEMPLATES, readStyle, TEMPLATE_IDS, templatesFor } from "@/lib/email-style";
import { buildClosing, checkDraft, repairDraft } from "@/server/modules/emails/draft-checks";
import { buildDraftSystemPrompt } from "@/server/modules/emails/draft-prompt";
import { cleanNotes, isOwnWriting, maskEmail, mentionsCompany } from "@/server/modules/emails/style-learn";
import { tidyDraftBody } from "@/server/modules/emails/tidy-draft";

const INPUTS = "Aarav Mehta\nBackend Engineer\nInternship at Fernhill Software\n2 freelance projects; shipped 3 web apps\nhttps://aarav.dev\n+91-XXXXXXXXXX\nNorthwind Logistics Private Limited";

describe("templates", () => {
  it.each(TEMPLATE_IDS)("%s: the example follows its own rules", (id) => {
    const t = EMAIL_TEMPLATES[id];
    const closing = `${t.signOff}\nAarav Mehta\n+91-XXXXXXXXXX`;
    const draft = { subject: t.sample.subject, body: t.sample.body, used_facts: t.sample.usedFacts };
    expect(t.sample.body.startsWith(t.greeting)).toBe(true);
    expect(t.sample.body.endsWith(closing)).toBe(true);
    expect(checkDraft(draft, { name: "Aarav Mehta", phone: "", inputs: INPUTS, words: t.words, closing })).toEqual([]);
    expect(tidyDraftBody(t.sample.body)).toBe(t.sample.body);
    expect(buildDraftSystemPrompt(t)).toContain(t.rules[0]);
  });

  it("gives basic templates to everyone and more to bigger plans", () => {
    expect(templatesFor("free")).toEqual(["simple", "short"]);
    expect(templatesFor("student")).toEqual(["simple", "short", "warm", "formal"]);
    expect(templatesFor("pro")).toHaveLength(6);
    expect(templatesFor("power")).toHaveLength(6);
    expect(planPoints(PLANS.student)).toContain("4 email templates");
  });

  it("fills in settings that were never saved", () => {
    expect(readStyle(null)).toMatchObject({ template: "simple", learnFromSent: false });
    expect(readStyle({ template: "warm" })).toMatchObject({ template: "warm", greeting: "" });
  });
});

describe("old companies stay out of new emails", () => {
  const sent = "Hi Priya,\n\nI loved using Zomato and want to join Zomato Pvt Ltd. See https://me.dev or mail a@b.com, +91 98765 43210.\n\nCheers,\nRiya Sharma";

  it("removes the company, person, links and numbers before AI reads an email", () => {
    const masked = maskEmail(sent, ["Zomato Private Limited"], "Riya Sharma");
    expect(masked).not.toMatch(/zomato|priya|riya|me\.dev|a@b|98765/i);
    expect(masked).toContain("Hi [name],");
    expect(maskEmail("Hello Sir/Ma'am,\nText", [], "")).toBe("Hello Sir/Ma'am,\nText");
  });

  it("drops notes that carry a name or a detail", () => {
    const notes = ["Opens with \"Hi\" and the first name.", "Says they want to join Zomato.", "Greets Priya by name.", "Links to https://me.dev", "Keeps emails near 60 words."];
    expect(cleanNotes(notes, [sent], ["Zomato Private Limited"])).toEqual(["Opens with \"Hi\" and the first name.", "Keeps emails near 60 words."]);
  });

  it("rejects a draft that names an old company, unless it is in this email's own facts", () => {
    const draft = { subject: "Hello", body: "I also wrote to Zomato last week.", used_facts: [] };
    const facts = { name: "", phone: "", inputs: "Tessera Health", otherCompanies: ["Zomato Private Limited"] };
    expect(checkDraft(draft, facts, { lenient: true }).join()).toMatch(/Remove "Zomato/);
    expect(checkDraft(draft, { ...facts, inputs: "Interned at Zomato" }).join()).not.toMatch(/different company/);
  });

  it("doesn't confuse a company with an everyday word", () => {
    expect(mentionsCompany("I build systems that scale.", "Scale")).toBe(false);
    expect(mentionsCompany("I applied to Scale.", "Scale")).toBe(true);
  });
});

it("gives no example to someone with their own voice, and never sends a placeholder", () => {
  expect(buildDraftSystemPrompt(EMAIL_TEMPLATES.simple)).toContain("Northwind");
  expect(buildDraftSystemPrompt(EMAIL_TEMPLATES.simple, true)).not.toContain("Northwind");
  expect(checkDraft({ subject: "Hi", body: "Hey [name], hello.", used_facts: [] }, { name: "", phone: "", inputs: "" }, { lenient: true }).join()).toMatch(/placeholder/);
});

describe("which sent emails count", () => {
  const ai = "Hello Sir/Ma'am, I am a backend engineer and I have shipped three web apps end to end for small clients.";
  const row = { id: "1", companyId: "c", companyName: "Acme", aiBody: ai, body: ai };
  it("skips AI drafts sent unchanged, small fixes, and old emails with no record", () => {
    expect(isOwnWriting(row)).toBe(false);
    expect(isOwnWriting({ ...row, body: ai.replace("three", "four") })).toBe(false);
    expect(isOwnWriting({ ...row, aiBody: null })).toBe(false);
  });
  it("counts edited emails and ones written from scratch", () => {
    expect(isOwnWriting({ ...row, body: "Hey, backend engineer here. Three apps live, happy to show you any of them." })).toBe(true);
    expect(isOwnWriting({ ...row, companyId: null, aiBody: null, body: "word ".repeat(30) })).toBe(true);
  });
});

describe("preferences reach the final email", () => {
  const base = { signOff: "", defaultSignOff: "Thank you,", signature: "", name: "Riya Sharma", phone: "+91 90000 11111" };
  it("uses the saved signature, with the exact name and phone once", () => {
    expect(buildClosing(base)).toBe("Thank you,\nRiya Sharma\n+91 90000 11111");
    expect(buildClosing({ ...base, signature: "Best regards,\nRiya\nPhone: 9000011111\nlinkedin.com/in/riya" })).toBe("Best regards,\nRiya Sharma\n+91 90000 11111\nlinkedin.com/in/riya");
    expect(buildClosing({ ...base, signOff: "Cheers", signature: "B.Tech student\nJaipur" })).toBe("Cheers,\nRiya Sharma\n+91 90000 11111\nJaipur");
  });
  it("doesn't leave two sign-offs", () => {
    const closing = buildClosing({ ...base, signOff: "With gratitude" });
    expect(repairDraft({ subject: "s", body: "Hi,\n\nText.\n\nWith gratitude,\nRiya" }, base.name, base.phone, closing).body).toBe(`Hi,\n\nText.\n\n${closing}`);
  });
  it("blocks what the user never wants mentioned", () => {
    const facts = { name: "", phone: "", inputs: "", never: "salary, notice period" };
    expect(checkDraft({ subject: "Hello", body: "My notice period is short.", used_facts: [] }, facts).join()).toMatch(/never to mention "notice period"/);
  });
});
