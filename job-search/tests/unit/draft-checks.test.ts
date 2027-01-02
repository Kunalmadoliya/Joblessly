import { describe, expect, it } from "vitest";
import { checkDraft, countWords, factIsGrounded, isStudentText, repairDraft, withoutStudentBits, withSubjects } from "@/server/modules/emails/draft-checks";
import { EMAIL_TEMPLATES } from "@/lib/email-style";
import { buildDraftSystemPrompt, buildDraftUserMessage, draftInputText, firstSentences, type DraftContext } from "@/server/modules/emails/draft-prompt";

const DRAFT_SYSTEM_PROMPT = buildDraftSystemPrompt(EMAIL_TEMPLATES.simple);

const ctx: DraftContext = {
  candidate: {
    name: "Riya Sharma",
    headline: "Frontend developer, React and TypeScript",
    city: "Jaipur",
    currentRole: "Frontend intern at Corvid Labs",
    topProjects: ["Built a booking app in React used by 3 clinics"],
    skills: "React, TypeScript, Tailwind",
    portfolio: "https://riya.example.dev",
    phone: "+91 90000 11111",
    candidateType: "intern",
    preferredArea: "Frontend engineering",
  },
  company: { name: "Tessera Health", whatTheyDo: "Tessera Health builds scheduling software for clinics.", location: "" },
  targetRole: "",
  jobPosting: "",
  recipientName: "",
  resumeAttached: true,
  language: "English",
  senderNotes: "",
  mustInclude: [],
  style: { words: { min: 70, max: 120 }, greeting: "Hello Sir/Ma'am,", describe: "", learned: [], always: "", never: "" },
  rewrite: null,
};

const goodBody = `Hello Sir/Ma'am,

I'm Riya, a frontend developer from Jaipur. I am applying for a role in frontend engineering at Tessera Health.

I have completed an internship at Corvid Labs, and I built a booking app in React that three clinics now use. I'd like to help your team make your clinic scheduling software faster and easier to use.

Are you open to a short chat about frontend roles?

Portfolio: https://riya.example.dev
I've attached my resume.

Thank you,
Riya Sharma
+91 90000 11111`;

const good = {
  subject: "Frontend developer for Tessera Health",
  body: goodBody,
  used_facts: ["Frontend intern at Corvid Labs", "built a booking app in React used by three clinics", "Tessera Health builds scheduling software for clinics"],
};
const facts = { name: ctx.candidate.name, phone: ctx.candidate.phone, inputs: draftInputText(ctx) };

describe("withSubjects", () => {
  it.each([
    ["Won the 2026 hackathon", "Won the 2026 hackathon. I also write React.", "I won the 2026 hackathon. I also write React."],
    ["Speaks Hindi and English", "Hello.\n\nSpeaks Hindi and English.", "Hello.\n\nI speak Hindi and English."],
    ["Can join in 2 weeks", "My work: https://a.dev\n\nCan join in 2 weeks. Thank you.", "My work: https://a.dev\n\nI can join in 2 weeks. Thank you."],
    ["Won the 2026 hackathon", "I won the 2026 hackathon.", "I won the 2026 hackathon."],
    ["React is my main skill", "React is my main skill.", "React is my main skill."],
    ["Attached a demo", "Attached is my resume.", "Attached is my resume."],
  ])("%s in %j", (fact, text, fixed) => expect(withSubjects(text, [fact])).toBe(fixed));
});

describe("checkDraft", () => {
  it("passes a draft that follows every rule", () => {
    expect(countWords(goodBody)).toBeGreaterThanOrEqual(60);
    expect(checkDraft(good, facts)).toEqual([]);
  });

  it("rejects a body that is too short or too long", () => {
    expect(checkDraft({ ...good, body: "Hello, hire me. Riya Sharma +91 90000 11111" }, facts).join()).toMatch(/words/);
    const long = `${goodBody}\n${"More words about me. ".repeat(20)}`;
    expect(checkDraft({ ...good, body: long }, facts).join()).toMatch(/between 70 and 120/);
  });

  it("rejects a subject over 8 words", () => {
    expect(checkDraft({ ...good, subject: "Application for the frontend developer role at Tessera Health please" }, facts).join()).toMatch(/subject/);
  });

  it.each(["I hope this email finds you well.", "your esteemed organisation", "I am passionate about code", "Thank you!", "I am writing to express my interest"])(
    "rejects the banned phrase: %s",
    (phrase) => {
      expect(checkDraft({ ...good, body: goodBody.replace("Hello Sir/Ma'am,", `Hello Sir/Ma'am,\n${phrase}`) }, facts).length).toBeGreaterThan(0);
    },
  );

  it("rejects facts that aren't in the inputs", () => {
    const out = checkDraft({ ...good, used_facts: [...good.used_facts, "5 years at Google"] }, facts);
    expect(out.join()).toMatch(/5 years at Google/);
  });

  it("needs the exact name and phone", () => {
    expect(checkDraft({ ...good, body: goodBody.replace("Riya Sharma", "Riya S.") }, facts).join()).toMatch(/name exactly/);
    expect(checkDraft({ ...good, body: goodBody.replace("+91 90000 11111", "9000011111") }, facts).join()).toMatch(/phone number/);
  });

  it("allows only one link", () => {
    const two = goodBody.replace("Portfolio: https://riya.example.dev", "Portfolio: https://riya.example.dev https://github.com/riya");
    expect(checkDraft({ ...good, body: two }, facts).join()).toMatch(/one link/);
  });
});

describe("factIsGrounded", () => {
  it("accepts exact and lightly paraphrased facts, and number words", () => {
    const inputs = draftInputText(ctx);
    expect(factIsGrounded("Frontend intern at Corvid Labs", inputs)).toBe(true);
    expect(factIsGrounded("booking app in React used by three clinics", inputs)).toBe(true);
    expect(factIsGrounded("led a team of 40 engineers at Amazon", inputs)).toBe(false);
  });
});

describe("draft prompt", () => {
  it("keeps the made-up example and no real user data", () => {
    expect(DRAFT_SYSTEM_PROMPT).toContain("Aarav Mehta");
    expect(DRAFT_SYSTEM_PROMPT).toContain("Never invent");
    expect(DRAFT_SYSTEM_PROMPT).not.toMatch(/Aman Verma|Kunal|Nimit/i);
  });

  it("lays out every input the prompt expects, leaving missing ones empty", () => {
    const msg = buildDraftUserMessage({ ...ctx, candidate: { ...ctx.candidate, portfolio: "" } });
    for (const label of ["CANDIDATE_PROFILE:", "COMPANY_CONTEXT:", "TARGET_ROLE:", "JOB_POSTING:", "RECIPIENT_NAME:", "RESUME_ATTACHED: true", "LANGUAGE: English"]) {
      expect(msg).toContain(label);
    }
    expect(msg).toMatch(/^portfolio: $/m);
    expect(msg).toContain("- Built a booking app in React used by 3 clinics");
  });

  it("takes the first two sentences of a company summary, and skips 'Not stated'", () => {
    expect(firstSentences("One. Two. Three.")).toBe("One. Two.");
    expect(firstSentences("Not stated")).toBe("");
    expect(firstSentences(null)).toBe("");
  });
});

describe("checkDraft: professional, past-tense wording", () => {
  it.each([
    ["I'm a B.Tech student in IT.", /student/],
    ["I studied B.Tech at my college.", /degree or college/],
    ["I'm a frontend intern.", /intern or a fresher/],
    ["I am working at Corvid Labs.", /past tense/],
    ["I currently work on React apps.", /past tense/],
  ])("rejects: %s", (sentence, why) => {
    const body = goodBody.replace("Hello Sir/Ma'am,", `Hello Sir/Ma'am,\n${sentence}`);
    expect(checkDraft({ ...good, body }, facts).join()).toMatch(why);
  });

  it("allows student wording when the target role is an internship", () => {
    const body = goodBody.replace("Hello Sir/Ma'am,", "Hello Sir/Ma'am,\nI'm a final-year student.");
    expect(checkDraft({ ...good, body }, { ...facts, internshipRole: true })).toEqual([]);
  });
});

describe("checkDraft: no false alarms on everyday words", () => {
  it("accepts 'be', 'me' and the resume flag as a used fact", () => {
    const body = goodBody.replace("Are you open to a short chat about frontend roles?", "If you have a relevant opening, I'd be glad to have a short chat. Let me know.");
    expect(checkDraft({ ...good, body, used_facts: [...good.used_facts, "RESUME_ATTACHED: true"] }, facts)).toEqual([]);
  });

  it("still rejects B.Tech, B.E. and BTech", () => {
    for (const d of ["B.Tech", "B.E.", "BTech", "M. Tech"]) {
      const body = goodBody.replace("Hello Sir/Ma'am,", `Hello Sir/Ma'am,\nI hold a ${d}.`);
      expect(checkDraft({ ...good, body }, facts).join()).toMatch(/degree/);
    }
  });
});

describe("factIsGrounded: labelled facts", () => {
  it("ignores an input label copied in front of a fact", () => {
    const inputs = draftInputText(ctx);
    for (const f of ["name: Riya Sharma", "phone: +91 90000 11111", "portfolio: https://riya.example.dev", "experience (completed; describe in the past tense): Frontend intern at Corvid Labs", "RESUME_ATTACHED: true"]) {
      expect(factIsGrounded(f, inputs)).toBe(true);
    }
    expect(factIsGrounded("name: Rahul Gupta", inputs)).toBe(false);
  });
});

describe("repairDraft", () => {
  it("writes the sign-off with the exact name and phone, replacing the model's version", () => {
    const body = goodBody.replace("Thank you,\nRiya Sharma\n+91 90000 11111", "Best regards,\nRiya\n+91-9000011111");
    const out = repairDraft({ subject: "Hi!", body }, "Riya Sharma", "+91 90000 11111");
    expect(out.body.endsWith("Thank you,\nRiya Sharma\n+91 90000 11111")).toBe(true);
    expect(out.body).not.toMatch(/Best regards/);
    expect(out.subject).toBe("Hi");
    expect(checkDraft({ ...good, body: out.body }, facts)).toEqual([]);
  });

  it("adds a sign-off when the model left it out, and drops exclamation marks", () => {
    const body = goodBody.replace("\n\nThank you,\nRiya Sharma\n+91 90000 11111", "").replace("short chat", "short chat!");
    const out = repairDraft({ subject: "s", body }, "Riya Sharma", "+91 90000 11111");
    expect(out.body).not.toMatch(/!/);
    expect(out.body.endsWith("\n\nThank you,\nRiya Sharma\n+91 90000 11111")).toBe(true);
  });

  it("leaves out the phone line when there is no phone", () => {
    const out = repairDraft({ subject: "s", body: "Hello,\n\nText.\n\nThanks,\nRiya" }, "Riya Sharma", "");
    expect(out.body).toBe("Hello,\n\nText.\n\nThank you,\nRiya Sharma");
  });
});

describe("checkDraft: phone format", () => {
  it("accepts the same phone written with different separators", () => {
    expect(checkDraft({ ...good, body: goodBody.replace("+91 90000 11111", "+91-90000-11111") }, facts)).toEqual([]);
  });
});

describe("checkDraft: lenient last try", () => {
  it("lets through a slightly long draft or a paraphrased used fact", () => {
    const longer = goodBody.replace("Are you open", `${"We can talk more. ".repeat(6)}Are you open`);
    const draft = { ...good, body: longer, used_facts: [...good.used_facts, "5 years at Google"] };
    expect(checkDraft(draft, facts).length).toBeGreaterThan(0);
    expect(checkDraft(draft, facts, { lenient: true })).toEqual([]);
  });

  it("still blocks student wording", () => {
    const body = goodBody.replace("a frontend developer", "a final-year B.Tech student");
    expect(checkDraft({ ...good, body }, facts, { lenient: true }).length).toBeGreaterThan(0);
  });
});

describe("withoutStudentBits", () => {
  it("drops student and degree parts of a resume headline", () => {
    expect(withoutStudentBits("Final-year B.Tech CSE, React and Node.js, 2 internships")).toBe("React and Node.js, 2 internships");
    expect(withoutStudentBits("MERN developer | BCA student")).toBe("MERN developer");
    expect(isStudentText("Built 3 web apps")).toBe(false);
  });
});
