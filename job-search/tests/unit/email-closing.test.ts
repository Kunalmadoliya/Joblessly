import { describe, expect, it } from "vitest";
import { buildClosing, extraSignature, fullName } from "@/lib/email-closing";
import { checkDraft, factIsSaid, repairDraft } from "@/server/modules/emails/draft-checks";

describe("fullName", () => {
  it("takes the surname from the sign-off when the account has only a first name", () => {
    expect(fullName("Riya", "Thank you,\nRiya Sharma\n+91 90000 11111")).toBe("Riya Sharma");
    expect(fullName("riya", "Riya Sharma | Developer")).toBe("Riya Sharma");
  });
  it("never changes a full name, and doesn't mistake other lines for one", () => {
    expect(fullName("Riya Sharma", "Riya S. Patel")).toBe("Riya Sharma");
    expect(fullName("Riya", "Regards,\nFrontend Developer\nriya.dev")).toBe("Riya");
    expect(fullName("Riya", "")).toBe("Riya");
  });
});

describe("the name comes once at the end", () => {
  const close = (name: string, signature: string) => buildClosing({ signOff: "", defaultSignOff: "Thank you,", signature, name, phone: "+91 90000 11111" });
  it.each([
    ["Riya Sharma", "Riya Sharma\nriya.dev"],
    ["Riya Sharma", "Riya\nriya.dev"],
    ["Riya", "Riya Sharma\nriya.dev"],
    ["Riya Kumari Sharma", "Riya Sharma\nriya.dev"],
    ["Riya Sharma", "RIYA SHARMA\n+91-9000011111\nriya.dev"],
  ])("%s with the sign-off %j", (name, signature) => {
    const full = fullName(name, signature);
    expect(close(full, signature)).toBe(`Thank you,\n${full}\n+91 90000 11111\nriya.dev`);
  });
  it("keeps what follows the name on the same line", () => {
    expect(close("Riya Sharma", "Riya Sharma | Developer")).toBe("Thank you,\nRiya Sharma\n+91 90000 11111\nDeveloper");
  });
  it("finds the extra lines of an old sign-off", () => {
    expect(extraSignature("Best regards,\nRiya Sharma\n+91 90000 11111\nriya.dev", "Riya Sharma")).toBe("riya.dev");
    expect(extraSignature("Thanks,\nRiya", "Riya Sharma")).toBe("");
  });
});

describe("introducing with the full name", () => {
  const fixed = (body: string) => repairDraft({ subject: "s", body }, "Riya Sharma", "", "Thank you,\nRiya Sharma").body.split("\n\n")[1];
  it("adds the surname once", () => {
    expect(fixed("Hello,\n\nI'm Riya, a developer.")).toBe("I'm Riya Sharma, a developer.");
    expect(fixed("Hello,\n\nMy name is Riya and I build apps.")).toBe("My name is Riya Sharma and I build apps.");
    expect(fixed("Hello,\n\nI’m Riya Sharma, a developer.")).toBe("I'm Riya Sharma, a developer.");
    expect(fixed("Hello,\n\nI am Riyadh based.")).toBe("I am Riyadh based.");
  });
});

describe("facts the user picked", () => {
  const body = "I won the Smart India Hackathon in 2025 and speak fluent German.";
  it("knows when an email says a fact in other words", () => {
    expect(factIsSaid("Winner of Smart India Hackathon 2025", body)).toBe(true);
    expect(factIsSaid("I speak German fluently", body)).toBe(true);
    expect(factIsSaid("Ran a robotics club for 3 years", body)).toBe(false);
  });
  it("trusts the model on a fact that had to be translated", () => {
    const fact = "maine teen saal robotics club chalaya";
    expect(factIsSaid(fact, "I ran a club for robots.", [fact])).toBe(true);
    expect(factIsSaid("Ran a cooking club for orphans", body, ["Ran a cooking club for orphans"])).toBe(false);
  });
  it("sends the draft back when one is missing, but not on the last try", () => {
    const draft = { subject: "Hello", body: `Hello,\n\n${body}`, used_facts: [] };
    const facts = { name: "", phone: "", inputs: "", words: { min: 5, max: 60 }, mustInclude: ["Ran a robotics club for 3 years"] };
    expect(checkDraft(draft, facts).join()).toMatch(/robotics club/);
    expect(checkDraft(draft, facts, { lenient: true })).toEqual([]);
  });
  it("lets a picked fact say what AI may not say on its own", () => {
    const draft = { subject: "Hello", body: "Hello,\n\nI currently work at Corvid Labs on billing tools.", used_facts: [] };
    const facts = { name: "", phone: "", inputs: "", words: { min: 5, max: 60 } };
    expect(checkDraft(draft, facts).join()).toMatch(/past tense/);
    expect(checkDraft(draft, { ...facts, asked: "I currently work at Corvid Labs" })).toEqual([]);
  });
});
