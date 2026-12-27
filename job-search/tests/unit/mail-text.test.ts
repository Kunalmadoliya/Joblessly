import { describe, expect, it } from "vitest";
import { mailToMarkdown } from "@/lib/mail-markdown";
import { htmlToText, readableText } from "@/server/integrations/mail-text";

const job = (title: string, where: string, when: string) =>
  `<table><tr><td><a href="https://jobs.example/${title.length}?a=(1)"><span style="display:block">${title}</span></a></td></tr><tr><td>${where}</td></tr><tr><td><span>${when}</span></td></tr></table>`;
const FEED = `<html><head><title>x</title><style>td{color:red}</style></head><body><div style="display:none">secret preheader</div><h1>Your job feed for 27 December 2026</h1><p>Jobs are based on your preferences, profile, and activity on Jobs</p>${job("Full Stack Developer", "Training Basket, New Delhi", "Posted 16 days ago")}${job("Software Engineer", "Acme, New Delhi", "Just posted")}</body></html>`;
const GLUED = "Your job feed for 27 December 2026Jobs are based on your preferences, profile, and activity on JobsFull Stack DeveloperTraining Basket, New DelhiPosted 16 days agoSoftware EngineerAcme, New DelhiJust posted";

describe("htmlToText", () => {
  it("starts a line where the design does, and a gap between cards", () => {
    expect(htmlToText(FEED)).toBe(
      [
        "Your job feed for 27 December 2026",
        "",
        "Jobs are based on your preferences, profile, and activity on Jobs",
        "",
        "Full Stack Developer (https://jobs.example/20?a=%281%29)",
        "Training Basket, New Delhi",
        "Posted 16 days ago",
        "",
        "Software Engineer (https://jobs.example/17?a=%281%29)",
        "Acme, New Delhi",
        "Just posted",
      ].join("\n"),
    );
  });

  it("puts the address of a linked card on its title", () => {
    expect(htmlToText(`<a href="https://a.in/1"><div>React Developer</div><div>Pune</div></a>`)).toBe("React Developer (https://a.in/1)\nPune");
  });

  it("keeps words whole and cells apart", () => {
    expect(htmlToText("<p>Jo<b>b</b>s</p><table><tr><td>Total</td><td>₹200</td></tr></table>")).toBe("Jobs\n\nTotal ₹200");
    expect(htmlToText("<ul><li>One</li><li>Two</li><li></li></ul>")).toBe("- One\n- Two");
    expect(htmlToText("<p>One<br><br>Two<br>Three</p>")).toBe("One\n\nTwo\nThree");
  });
});

describe("readableText", () => {
  it("uses the HTML half when the plain half is glued together", () => {
    expect(readableText(GLUED, FEED)).toBe(htmlToText(FEED));
  });

  it("keeps a plain half that reads well", () => {
    const plain = "Hi Kunal,\n\nCan you join on Monday at 11?\n\nThanks,\nPriya";
    expect(readableText(plain, "<p>Hi Kunal,</p><p>Can you join on Monday at 11?</p><p>Thanks,<br>Priya</p>")).toBe(plain);
    expect(readableText(plain, "")).toBe(plain);
  });

  it("falls back to the HTML half when there is no plain half", () => {
    expect(readableText(" ", "<p>Hello</p>")).toBe("Hello");
  });
});

it("shows each job on its own lines, with a linked title", () => {
  const md = mailToMarkdown(readableText(GLUED, FEED));
  expect(md).toContain("[Full Stack Developer](<https://jobs.example/20?a=%281%29>)");
  expect(md).toMatch(/Training Basket, New Delhi {2}\nPosted 16 days ago\n\n/);
  expect(md).not.toContain("DelhiPosted");
});
