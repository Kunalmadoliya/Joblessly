import { describe, expect, it } from "vitest";
import { designedHtml } from "@/server/integrations/mail-html";

const wrap = (inner: string, head = "") => `<html><head>${head}</head><body bgcolor="#eee" onload="x()"><table><tr><td>${inner}</td></tr></table></body></html>`;

describe("designedHtml", () => {
  it("leaves emails that are only words to the text view", () => {
    expect(designedHtml("")).toBeNull();
    expect(designedHtml("<div>Hi Kunal,<br>Thanks</div>")).toBeNull();
  });

  it("removes everything that could run, load a page or ask for input", () => {
    const out = designedHtml(
      wrap(
        `<script>a()</script><img src=x onerror="b()"><svg onload="c()"></svg><iframe src="https://x.com"></iframe><form action="https://x.com"><input name="password"><p>Hello</p></form><a href="java&#10;script:d()">One</a><a href="JAVASCRIPT:e()">Two</a><!--[if mso]><p>Outlook</p><![endif]-->`,
        `<meta http-equiv="refresh" content="0;url=https://x.com"><base href="https://x.com"><link rel="stylesheet" href="https://x.com/a.css">`,
      ),
    )!;
    expect(out).not.toMatch(/script|onerror|onload|<svg|iframe|<form|<input|refresh|<base|<link|x\.com|Outlook/i);
    expect(out).toContain("<p>Hello</p>");
    expect(out).toContain("<a>Two</a>");
  });

  it("keeps the design and the safe links", () => {
    const out = designedHtml(wrap(`<a href=" https://jobs.in/1?a=1&amp;b=2" target="_self" style="color:red">View</a>`, "<style>td{color:blue}</style>"))!;
    expect(out).toContain("<style>td{color:blue}</style>");
    expect(out).toContain('bgcolor="#eee"');
    expect(out).toContain('href="https://jobs.in/1?a=1&amp;b=2" style="color:red" rel="noopener noreferrer nofollow"');
    expect(out).not.toContain("_self");
  });

  it("holds remote pictures back and drops tracking pixels", () => {
    const out = designedHtml(wrap(`<img src="http://a.in/logo.png" srcset="https://a.in/2x.png 2x" alt="Logo"><img src="https://a.in/open.gif" width="1" height="1"><img src="cid:abc"><img src="data:image/png;base64,AA">`))!;
    expect(out).toContain('data-src="https://a.in/logo.png"');
    expect(out).not.toMatch(/ src="http|srcset|open\.gif|cid:/);
    expect(out).toContain('src="data:image/png;base64,AA"');
  });

  it("does not let the email size itself from the frame", () => {
    expect(designedHtml(wrap(`<div style="min-height:100vh">x</div>`, "<style>td{height:50vh}</style>"))).not.toContain("vh");
  });
});
