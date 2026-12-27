import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ env: () => ({}), features: { openai: () => false } }));
vi.mock("@/server/integrations/openai", () => ({ OPENAI_TIMEOUT_MS: 1000 }));

const { companyTokens, verifyWebContacts } = await import("@/server/modules/companies/web-lookup");

const phone = (value: string, needle: string, sourceUrl: string) => ({
  contact: { kind: "phone" as const, value, label: null, sourceUrl, confidence: 55 },
  needle,
});
const pages = (map: Record<string, string>) => async (url: string) => map[url] ?? null;

describe("companyTokens", () => {
  it("drops legal suffixes and adds the domain label", () => {
    expect(companyTokens("Polaris Aviation Pvt. Ltd", ["polarisaviation.com"])).toEqual(["polaris aviation", "polarisaviation"]);
  });
});

describe("verifyWebContacts", () => {
  const who = { company: "Nimittech", domain: "nimittech.com", website: "nimittech.com" };

  it("keeps a number written on the company's own page", async () => {
    const out = await verifyWebContacts(
      [phone("+919876543210", "9876543210", "https://nimittech.com/contact")],
      who,
      pages({ "https://nimittech.com/contact": "Call us: +91 98765-43210" }),
    );
    expect(out).toHaveLength(1);
    expect(out[0].confidence).toBe(65);
  });

  it("takes the country code the page writes, not the one the search model guessed", async () => {
    const out = await verifyWebContacts(
      [phone("+17275128646", "7275128646", "https://nimittech.com/contact")],
      who,
      pages({ "https://nimittech.com/contact": "📞 Call Us +91 7275128646 Available during business hours" }),
    );
    expect(out.map((c) => c.value)).toEqual(["+917275128646"]);
  });

  it("reads the country code off the page even when the text runs together", async () => {
    const out = await verifyWebContacts(
      [phone("+17275128646", "7275128646", "https://nimittech.com/contact")],
      who,
      pages({ "https://nimittech.com/contact": "WhatsApp+91 7275128646Message us" }),
    );
    expect(out.map((c) => c.value)).toEqual(["+917275128646"]);
  });

  it("drops a number the cited page does not contain", async () => {
    const out = await verifyWebContacts(
      [phone("+919876543210", "9876543210", "https://nimittech.com/contact")],
      who,
      pages({ "https://nimittech.com/contact": "Call us: +91 91111 22222" }),
    );
    expect(out).toEqual([]);
  });

  it("drops a number whose source can't be read as a page (image CDN, PDF)", async () => {
    const out = await verifyWebContacts([phone("+919876543210", "9876543210", "https://5.imimg.com/data5/x.jpg")], who, pages({}));
    expect(out).toEqual([]);
  });

  it("drops another organisation's number on a third-party page that never names the company", async () => {
    const out = await verifyWebContacts(
      [phone("+914023456789", "4023456789", "https://tspa.gov.in/contact")],
      { company: "Facebook", domain: "facebook.com", website: "facebook.com" },
      pages({ "https://tspa.gov.in/contact": "State Police Academy, Hyderabad. Phone 040-2345 6789. Directions and timings." }),
    );
    expect(out).toEqual([]);
  });

  it("keeps a third-party listing that names the company next to the number, at lower confidence", async () => {
    const out = await verifyWebContacts(
      [phone("+919876543210", "9876543210", "https://naukri.com/nimittech-jobs")],
      who,
      pages({ "https://naukri.com/nimittech-jobs": "Nimittech Pvt Ltd is hiring. HR: 98765 43210" }),
    );
    expect(out).toHaveLength(1);
    expect(out[0].confidence).toBe(45);
  });
});
