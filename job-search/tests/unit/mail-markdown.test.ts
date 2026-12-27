import { describe, expect, it } from "vitest";
import { mailToMarkdown } from "@/lib/mail-markdown";

describe("mailToMarkdown", () => {
  it("cleans up a Google security notice", () => {
    const md = mailToMarkdown(
      "[image: Google]\nYou allowed Joblessly access to some of your Google Account data\n\nCheck activity\n<https://accounts.google.com/a?b=(1)&c=2>\nTo make changes at any time to the access that Joblessly has to your data,\ngo to your Google Account\n<https://accounts.google.com/x>\nYou can also see security activity at\nhttps://myaccount.google.com/notifications",
    );
    expect(md).toBe(
      "You allowed Joblessly access to some of your Google Account data\n\n[Check activity](<https://accounts.google.com/a?b=(1)&c=2>)\n\nTo make changes at any time to the access that Joblessly has to your data,\n[go to your Google Account](<https://accounts.google.com/x>)\n\nYou can also see security activity at  \nhttps://myaccount.google.com/notifications",
    );
  });

  it("names a link after its site when there are no words for it", () => {
    expect(mailToMarkdown("Hello\n\n<https://www.zoho.com/jobs?id=1>")).toBe("Hello\n\n[zoho.com](<https://www.zoho.com/jobs?id=1>)");
    expect(mailToMarkdown("https://a.com/x <https://a.com/x>")).toBe("[a.com](<https://a.com/x>)");
  });

  it("links the label our HTML reader writes as text (address)", () => {
    expect(mailToMarkdown("View job (https://x.com/1) | Unsubscribe (https://x.com/2)")).toBe("[View job](<https://x.com/1>) | [Unsubscribe](<https://x.com/2>)");
  });

  it("keeps short lines apart and joins wrapped ones", () => {
    expect(mailToMarkdown("Regards,\nPriya\nZoho")).toBe("Regards,  \nPriya  \nZoho");
    const long = "Thanks for applying. We read your resume and would like to talk to you";
    expect(mailToMarkdown(`${long}\nthis week.`)).toBe(`${long}\nthis week.`);
  });

  it("does not turn ordinary mail text into headings, code or lists", () => {
    expect(mailToMarkdown("Priya\n-----\n#1 choice\n    indented\n2026. A good year")).toBe("Priya  \n\n---\n\n\\#1 choice  \nindented  \n2026\\. A good year");
  });
});
