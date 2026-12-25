import { describe, expect, it } from "vitest";
import { extractContacts, isJunkEmail, labelForEmail } from "@/server/modules/companies/crawler/contact-extractor";

const page = (body: string, head = "") => `<html><head>${head}</head><body>${body}</body></html>`;
const emails = (r: ReturnType<typeof extractContacts>) => r.contacts.filter((c) => c.kind === "email").map((c) => c.value).sort();
const phones = (r: ReturnType<typeof extractContacts>) => r.contacts.filter((c) => c.kind === "phone").map((c) => c.value).sort();

describe("labelForEmail", () => {
  it("ranks hiring mailboxes above general ones", () => {
    expect(labelForEmail("careers")).toEqual({ label: "Hiring", boost: 30 });
    expect(labelForEmail("hr")).toEqual({ label: "Hiring", boost: 30 });
    expect(labelForEmail("info")).toEqual({ label: "General", boost: 10 });
    expect(labelForEmail("rahul.k")).toEqual({ label: null, boost: 0 });
  });
});

describe("isJunkEmail", () => {
  it.each(["noreply@acme.in", "no-reply@acme.in", "do-not-reply@acme.in", "logo@2x.png", "user@example.com", "abc@wixpress.com"])(
    "drops %s",
    (v) => expect(isJunkEmail(v)).toBe(true),
  );
  it.each(["hr@acme.in", "careers@acme.co.in", "priya@acme.in"])("keeps %s", (v) => expect(isJunkEmail(v)).toBe(false));
});

describe("extractContacts: emails", () => {
  it("reads mailto links and plain text, lower-cased and deduped", () => {
    const r = extractContacts(
      page(`<a href="mailto:HR@Acme.in?subject=Hi">Mail HR</a><p>Write to hr@acme.in or info@acme.in</p>`),
      "https://acme.in/contact",
      "acme.in",
    );
    expect(emails(r)).toEqual(["hr@acme.in", "info@acme.in"]);
  });

  it("drops junk addresses and image file names", () => {
    const r = extractContacts(page(`<p>noreply@acme.in logo@2x.png test@example.com</p>`), "https://acme.in/", "acme.in");
    expect(emails(r)).toEqual([]);
  });

  it("ignores text inside scripts and styles", () => {
    const r = extractContacts(page(`<script>var e = "hidden@acme.in";</script><p>Hello</p>`), "https://acme.in/", "acme.in");
    expect(emails(r)).toEqual([]);
  });

  it("trusts own-domain hiring addresses on career pages most", () => {
    const r = extractContacts(page(`<p>careers@acme.in someone@gmail.com</p>`), "https://acme.in/careers", "acme.in");
    const byValue = Object.fromEntries(r.contacts.map((c) => [c.value, c]));
    expect(byValue["careers@acme.in"].confidence).toBe(95);
    expect(byValue["careers@acme.in"].label).toBe("Hiring");
    expect(byValue["someone@gmail.com"].confidence).toBe(35);
  });

  it("counts subdomains as the company's own", () => {
    const r = extractContacts(page(`<p>jobs@mail.acme.in</p>`), "https://acme.in/", "acme.in");
    expect(r.contacts[0].confidence).toBe(85);
  });
});

describe("extractContacts: phones", () => {
  it("normalises tel: links and Indian numbers in text to E.164", () => {
    const r = extractContacts(
      page(`<a href="tel:+91-98765-43210">Call</a><p>Office: 098765 43211</p>`),
      "https://acme.in/contact",
      "acme.in",
    );
    expect(phones(r)).toEqual(["+919876543210", "+919876543211"]);
  });

  it("skips fax numbers and year ranges", () => {
    const r = extractContacts(page(`<p>Fax: 98765 43210</p><p>Since 2019-2024 we grew</p>`), "https://acme.in/", "acme.in");
    expect(phones(r)).toEqual([]);
  });

  it("ignores a copyright year range that runs into a street address (python.org regression)", () => {
    const r = extractContacts(page("<p>copyright © 1990-2014, <span>, 9450 SW Gemini Dr</span></p>"), "https://python.org/about/legal/", "python.org");
    expect(phones(r)).toEqual([]);
  });

  it("skips bare digit runs with no phone word before them", () => {
    const r = extractContacts(page(`<p>Order ID 9876543210 shipped</p><p>CIN U72900 9876543212</p>`), "https://acme.in/", "acme.in");
    expect(phones(r)).toEqual([]);
  });

  it("keeps numbers written with a country code even without a phone word", () => {
    const r = extractContacts(page(`<p>Bengaluru +91 98765 43210</p>`), "https://acme.in/", "acme.in");
    expect(phones(r)).toEqual(["+919876543210"]);
  });

  it("does not read 'hr' inside other words as a hiring line", () => {
    const r = extractContacts(page(`<p>Open through the week, call 98765 43210</p>`), "https://acme.in/", "acme.in");
    expect(r.contacts[0].label).toBeNull();
  });

  it("labels numbers near hiring words", () => {
    const r = extractContacts(page(`<p>For HR call 98765 43210</p>`), "https://acme.in/", "acme.in");
    expect(r.contacts[0]).toMatchObject({ kind: "phone", label: "Hiring", confidence: 65 });
  });
});

describe("extractContacts: page details", () => {
  it("returns title, description and links", () => {
    const r = extractContacts(
      page(`<a href="/careers">Jobs</a>`, `<title> Acme </title><meta name="description" content=" We build things ">`),
      "https://acme.in/",
      "acme.in",
    );
    expect(r.title).toBe("Acme");
    expect(r.description).toBe("We build things");
    expect(r.links).toContain("/careers");
  });
});
