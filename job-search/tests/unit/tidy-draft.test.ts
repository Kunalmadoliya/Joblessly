import { describe, expect, it } from "vitest";
import { tidyDraftBody, withHttps } from "@/server/modules/emails/tidy-draft";

const draft = `Hello Sir/Ma'am,

I'm Aman, a full stack developer from Pune. I'm writing to apply for software engineer roles at Acme.

I can help build useful product features for Acme's apps.

aman.dev | linkedin.com/in/aman | github.com/aman

I've attached my resume for your reference.

Thank you for your time.
Best regards,
Aman Verma
+91-9000000000
aman@gmail.com
aman.dev
linkedin.com/in/aman`;

describe("tidyDraftBody", () => {
  const out = tidyDraftBody(draft);

  it("turns a row of links into one portfolio link with https", () => {
    expect(out).toContain("\nPortfolio: https://aman.dev\n");
    expect(out).not.toMatch(/github\.com|\|/);
  });

  it("keeps only the name and phone in the sign-off", () => {
    expect(out.endsWith("Best regards,\nAman Verma\n+91-9000000000")).toBe(true);
    expect(out).not.toContain("aman@gmail.com");
  });

  it("leaves one link in the whole email", () => {
    expect(out.match(/https?:\/\//g)).toHaveLength(1);
  });

  it("uses LinkedIn when it's the only link", () => {
    expect(tidyDraftBody("Hi,\n\nlinkedin.com/in/aman | github.com/aman\n\nBest regards,\nAman")).toContain("LinkedIn: https://linkedin.com/in/aman");
  });

  it("keeps a labelled link line and adds https", () => {
    expect(tidyDraftBody("Hi,\n\nPortfolio: aman.dev\n\nThanks")).toContain("Portfolio: https://aman.dev");
  });

  it("drops a second link line", () => {
    const body = tidyDraftBody("Hi,\n\nPortfolio: https://aman.dev\n\nlinkedin.com/in/aman\n\nThanks");
    expect(body).not.toContain("linkedin");
  });
});

describe("withHttps", () => {
  it("adds https to bare domains, not to emails or existing URLs", () => {
    expect(withHttps("See aman.dev.")).toBe("See https://aman.dev.");
    expect(withHttps("Mail aman@gmail.com")).toBe("Mail aman@gmail.com");
    expect(withHttps("At https://aman.dev/work")).toBe("At https://aman.dev/work");
    expect(withHttps("www.aman.in/projects")).toBe("https://www.aman.in/projects");
  });

  it("leaves ordinary words with dots alone", () => {
    expect(withHttps("I use Node.js and Next.js. Meta's apps.")).toBe("I use Node.js and Next.js. Meta's apps.");
  });
});

describe("degrees are not links", () => {
  it("leaves B.Tech, M.Tech and B.Com alone and still links the portfolio", () => {
    expect(withHttps("I did a B.Tech in IT, then M.Tech and b.tech and B.Com.")).toBe("I did a B.Tech in IT, then M.Tech and b.tech and B.Com.");
    const out = tidyDraftBody("Hello,\n\nI'm a B.Tech graduate.\n\nPortfolio: https://www.kunal.me\n\nThank you,\nKunal");
    expect(out).toContain("I'm a B.Tech graduate.");
    expect(out).toContain("Portfolio: https://www.kunal.me");
    expect(out).not.toMatch(/https:\/\/b\.tech/i);
  });
});
