import { describe, expect, it } from "vitest";
import { looksLikeResume } from "@/server/modules/resume/resume-text";

const resume = `Priya Sharma
priya@gmail.com | +91 98765 43210 | linkedin.com/in/priya
Education
B.Tech CSE, 2026
Skills
React, Node.js, SQL
Projects
ShopLite: a React store used by 300 students.`;

describe("looksLikeResume", () => {
  it("accepts a resume with contact details and sections", () => {
    expect(looksLikeResume(resume)).toBe(true);
  });

  it("accepts a phone number as the only contact", () => {
    expect(looksLikeResume(resume.replace(/priya@gmail.com \| /, "").replace(/ \| linkedin.com\/in\/priya/, ""))).toBe(true);
  });

  it("rejects text with no way to reach the person", () => {
    expect(looksLikeResume("Education\nB.Tech\nSkills\nReact\nProjects\nA store app")).toBe(false);
  });

  it("rejects an invoice or an article that has an email but no resume sections", () => {
    expect(looksLikeResume("Invoice #4421\nBilled to: accounts@acme.in\nAmount due: 12,000\nThank you for your business.")).toBe(false);
    expect(looksLikeResume("Contact the editor at desk@news.in. Markets rose today as investors weighed the budget...")).toBe(false);
  });

  it("needs two different sections, not one word repeated", () => {
    expect(looksLikeResume("me@x.in\nskills skills skills skill")).toBe(false);
  });
});
