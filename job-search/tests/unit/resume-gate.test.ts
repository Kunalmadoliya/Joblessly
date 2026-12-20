import { describe, expect, it } from "vitest";
import {
  decideGate,
  detectHeadings,
  GATE,
  inCooldown,
  profileLooksReal,
  scoreResumeText,
  type Classification,
} from "@/server/modules/resume/resume-gate";

const filler = (n: number) => Array.from({ length: n }, (_, i) => `word${i}`).join(" ");

const RESUME = `Priya Nair
priya.nair@example.com | +91 98765 43210 | Bengaluru

Summary
Frontend developer who builds fast, accessible web apps.

Experience
Frontend Intern, Lumen Labs, Jan 2025 - Present
Built a dashboard used by 40 support agents.

Projects
ShopLite: a React storefront with cart and checkout.

Education
B.Tech Computer Science, 2021 - 2025

Skills
React, TypeScript, Node.js, PostgreSQL
${filler(160)}`;

const INVOICE = `TAX INVOICE
Invoice No: 4421   Due Date: 30 Dec 2026
Bill To: Acme Traders, GSTIN 29ABCDE1234F1Z5
HSN  Description  Unit Price  Qty  Amount
Subtotal 12,000  Amount due 14,160
Terms and Conditions: payment within 15 days.
${filler(200)}`;

const JD = `Job Description: Backend Engineer
About the role
We are looking for a backend engineer to join our payments team.
Responsibilities
Design APIs. Own services end to end.
Requirements
3+ years with Go or Java. Apply now at careers@acme.example.
${filler(200)}`;

const ID_DOC = `GOVERNMENT OF INDIA
Unique Identification Authority of India
Aadhaar
Name: Rahul Kumar  DOB: 01/01/2000  Male
1234 5678 9012
${filler(150)}`;

const PAPER = `Abstract
We study retrieval-augmented generation for low-resource languages.
1 Introduction
Large language models...
5 Conclusion
References
[1] Lewis et al. 2020.
${filler(300)}`;

const resumeClass = (confidence = 0.95): Classification => ({ document_type: "resume", is_resume: true, confidence, reason: "A CV" });
const notResume = (t: Classification["document_type"], confidence = 0.95): Classification => ({ document_type: t, is_resume: false, confidence, reason: "x" });

describe("scoreResumeText", () => {
  it("passes a real resume", () => {
    const h = scoreResumeText(RESUME);
    expect(h.passes).toBe(true);
    expect(h.looksLikeId).toBe(false);
    expect(h.headings).toEqual(expect.arrayContaining(["summary", "experience", "projects", "education", "skills"]));
  });

  it.each([
    ["an invoice", INVOICE],
    ["a job description", JD],
    ["an ID document", ID_DOC],
    ["an academic paper", PAPER],
  ])("doesn't pass %s, and scores it as clearly not a resume", (_, text) => {
    const h = scoreResumeText(text);
    expect(h.passes).toBe(false);
    expect(h.clearFail).toBe(true);
  });

  it("flags identity documents", () => {
    expect(scoreResumeText(ID_DOC).looksLikeId).toBe(true);
    expect(scoreResumeText(RESUME).looksLikeId).toBe(false);
  });

  it("finds headings only on short heading lines", () => {
    expect(detectHeadings("EDUCATION:\nI have a lot of experience in many things and skills too, as this long line shows")).toEqual(["education"]);
  });
});

describe("decideGate", () => {
  const passing = scoreResumeText(RESUME);
  const failing = scoreResumeText(INVOICE);

  it("extracts only when the rules pass and the classifier is sure it's a resume", () => {
    expect(decideGate(passing, resumeClass(), false)).toEqual({ kind: "extract" });
    expect(decideGate(passing, resumeClass(0.6), false).kind).toBe("needs_confirmation");
  });

  it("rejects what the classifier is sure isn't a resume, naming what it looks like", () => {
    const out = decideGate(failing, notResume("invoice"), false);
    expect(out.kind).toBe("not_resume");
    expect(out.kind === "not_resume" && out.message).toMatch(/looks like an invoice, not a resume/);
  });

  it("asks the user when it's in between", () => {
    expect(decideGate(failing, resumeClass(0.9), false).kind).toBe("needs_confirmation");
    expect(decideGate(passing, notResume("cover_letter", 0.5), false).kind).toBe("needs_confirmation");
  });

  it("lets an unsure file through after the user's one override", () => {
    expect(decideGate(failing, resumeClass(0.5), true)).toEqual({ kind: "extract" });
  });

  it("always rejects ID documents, even with an override", () => {
    expect(decideGate(scoreResumeText(ID_DOC), notResume("id_document"), true).kind).toBe("id_document");
    expect(decideGate(scoreResumeText(ID_DOC), null, false).kind).toBe("id_document");
  });

  it("decides on the rules alone when AI is off", () => {
    expect(decideGate(passing, null, false).kind).toBe("extract");
    expect(decideGate(failing, null, false).kind).toBe("not_resume");
  });
});

describe("profileLooksReal", () => {
  const empty = { name: "", hasContact: false, education: "", hasExperienceOrProjects: false, skills: "" };
  it("needs 2 of name, contact, education, experience or projects, skills", () => {
    expect(profileLooksReal(empty)).toBe(false);
    expect(profileLooksReal({ ...empty, name: "Priya" })).toBe(false);
    expect(profileLooksReal({ ...empty, name: "Priya", skills: "React" })).toBe(true);
  });
});

describe("inCooldown", () => {
  const now = new Date("2026-12-20T10:00:00Z");
  const at = (minAgo: number) => new Date(now.getTime() - minAgo * 60_000);
  it("starts after 3 rejections in a row and lasts 15 minutes", () => {
    const three = [{ status: "not_resume", updatedAt: at(1) }, { status: "no_text", updatedAt: at(2) }, { status: "invalid_file", updatedAt: at(3) }];
    expect(inCooldown(three, now)).toBe(true);
    expect(inCooldown(three.map((r) => ({ ...r, updatedAt: at(GATE.cooldownMs / 60_000 + 1) })), now)).toBe(false);
  });
  it("doesn't start when a recent upload was fine", () => {
    expect(inCooldown([{ status: "not_resume", updatedAt: at(1) }, { status: "parsed", updatedAt: at(2) }, { status: "not_resume", updatedAt: at(3) }], now)).toBe(false);
    expect(inCooldown([{ status: "not_resume", updatedAt: at(1) }], now)).toBe(false);
  });
});
