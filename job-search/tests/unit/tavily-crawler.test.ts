import { beforeEach, describe, expect, it, vi } from "vitest";

// Tavily is faked: these check which pages we pay to read and what we pull out of them.
const fake = vi.hoisted(() => ({
  mapped: [] as string[],
  mapFails: false,
  pages: new Map<string, string>(),
  extractCalls: [] as string[][],
}));
vi.mock("@/server/integrations/tavily", () => ({
  mapSite: async () => {
    if (fake.mapFails) throw new Error("map down");
    return fake.mapped;
  },
  extractPages: async (urls: string[]) => {
    fake.extractCalls.push(urls);
    return urls.filter((u) => fake.pages.has(u)).map((u) => ({ url: u, content: fake.pages.get(u)! }));
  },
}));

const { choosePages, crawlWithTavily, TAVILY_MAX_PAGES } = await import("@/server/modules/companies/crawler/tavily-crawler");
const { extractContactsFromMarkdown } = await import("@/server/modules/companies/crawler/contact-extractor");

const home = "https://acme.in/";

beforeEach(() => {
  fake.mapped = [];
  fake.mapFails = false;
  fake.pages.clear();
  fake.extractCalls.length = 0;
});

describe("choosePages", () => {
  it("reads the homepage first, then contact, careers and about pages, never more than 10", () => {
    const mapped = [
      ...Array.from({ length: 15 }, (_, i) => `https://acme.in/products/item-${i}`),
      "https://acme.in/about",
      "https://www.acme.in/careers/",
      "https://acme.in/contact-us#form",
      "https://acme.in/privacy",
      "https://acme.in/brochure.pdf",
      "https://other.com/contact",
    ];
    const pages = choosePages(home, "acme.in", mapped);
    expect(pages).toHaveLength(TAVILY_MAX_PAGES);
    expect(pages.slice(0, 4)).toEqual(["https://acme.in/", "https://acme.in/contact-us", "https://www.acme.in/careers/", "https://acme.in/about"]);
    expect(pages.join(" ")).not.toMatch(/privacy|\.pdf|other\.com/);
  });

  it("guesses common contact pages when the map finds none", () => {
    expect(choosePages(home, "acme.in", [])).toEqual([
      "https://acme.in/",
      "https://acme.in/contact",
      "https://acme.in/careers",
      "https://acme.in/about",
    ]);
  });
});

describe("extractContactsFromMarkdown", () => {
  it("finds emails and phones in text and in mailto/tel links, and labels hiring ones", () => {
    const md = [
      "# Acme Robotics",
      "We build warehouse robots for Indian factories and logistics companies.",
      "Write to [us](mailto:hello@acme.in) or call [+91 98765 43210](tel:+919876543210).",
      "For jobs: careers@acme.in, HR desk +91 22 4000 1234",
      "![logo](https://acme.in/logo.png)",
    ].join("\n");
    const out = extractContactsFromMarkdown(md, "https://acme.in/careers", "acme.in");
    expect(out.title).toBe("Acme Robotics");
    expect(out.description).toMatch(/warehouse robots/);
    const byValue = Object.fromEntries(out.contacts.map((c) => [c.value, c]));
    expect(byValue["hello@acme.in"]).toMatchObject({ kind: "email", label: "General" });
    expect(byValue["careers@acme.in"]).toMatchObject({ kind: "email", label: "Hiring" });
    expect(byValue["+919876543210"]).toMatchObject({ kind: "phone" });
    expect(byValue["+912240001234"]).toMatchObject({ kind: "phone", label: "Hiring" });
  });
});

describe("crawlWithTavily", () => {
  it("reads the chosen pages in one call and merges their contacts", async () => {
    fake.mapped = ["https://acme.in/contact"];
    fake.pages.set("https://acme.in/contact", "Email [hr@acme.in](mailto:hr@acme.in)");
    fake.pages.set("https://acme.in/", "# Acme\nAcme builds warehouse robots for factories across India and abroad.");
    const seen: string[] = [];
    const out = await crawlWithTavily(home, "acme.in", { onPage: (u) => seen.push(u) });
    expect(fake.extractCalls).toHaveLength(1);
    expect(out.pages).toBe(2);
    expect(out.title).toBe("Acme");
    expect(out.contacts.map((c) => c.value)).toEqual(["hr@acme.in"]);
    expect(seen[0]).toBe("https://acme.in/");
  });

  it("still reads the homepage and guesses when the map fails", async () => {
    fake.mapFails = true;
    fake.pages.set("https://acme.in/", "# Acme");
    const out = await crawlWithTavily(home, "acme.in");
    expect(fake.extractCalls[0][0]).toBe("https://acme.in/");
    expect(out.pages).toBe(1);
  });
});
