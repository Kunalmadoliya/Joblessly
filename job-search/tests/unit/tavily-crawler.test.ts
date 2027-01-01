import { beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  mapped: [] as string[],
  mapFails: false,
  pages: new Map<string, string>(),
  advanced: new Map<string, string>(),
  sitemap: null as string | null,
  extractCalls: [] as string[][],
  depths: [] as string[],
}));
vi.mock("@/server/integrations/tavily", () => ({
  mapSite: async () => {
    if (fake.mapFails) throw new Error("map down");
    return fake.mapped;
  },
  extractPages: async (urls: string[], depth = "basic") => {
    fake.extractCalls.push(urls);
    fake.depths.push(depth);
    const from = depth === "advanced" ? fake.advanced : fake.pages;
    return urls.filter((u) => from.has(u)).map((u) => ({ url: u, content: from.get(u)! }));
  },
}));
vi.mock("@/server/modules/companies/crawler/safe-fetch", () => ({
  fetchXml: async (url: string) => (fake.sitemap ? { url, status: 200, html: fake.sitemap } : null),
}));

const { choosePages, crawlWithTavily, pagesFromSitemap, TAVILY_MAX_PAGES } = await import("@/server/modules/companies/crawler/tavily-crawler");
const { extractContactsFromMarkdown } = await import("@/server/modules/companies/crawler/contact-extractor");

const home = "https://acme.in/";

beforeEach(() => {
  fake.mapped = [];
  fake.mapFails = false;
  fake.pages.clear();
  fake.advanced.clear();
  fake.sitemap = null;
  fake.extractCalls.length = 0;
  fake.depths.length = 0;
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
    fake.pages.set("https://acme.in/", "# Acme\n" + "Acme builds warehouse robots for factories across India and abroad. ".repeat(4));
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

  it("reads JavaScript sites in advanced mode, with pages from the sitemap when the map is empty", async () => {
    const full = "Acme builds warehouse robots for factories across India. ".repeat(5);
    fake.sitemap = "<urlset><url><loc>https://acme.in/company/our-story</loc></url></urlset>";
    fake.pages.set("https://acme.in/contact", "Fill out the form.");
    fake.advanced.set("https://acme.in/", `${full} Call [us](tel:+919876543210) or info@acme.in`);
    fake.advanced.set("https://acme.in/company/our-story", full);
    const out = await crawlWithTavily(home, "acme.in");
    expect(fake.depths).toEqual(["basic", "advanced"]);
    expect(fake.extractCalls[0]).toContain("https://acme.in/company/our-story");
    expect(fake.extractCalls[1].length).toBeLessThanOrEqual(5);
    expect(out.pages).toBe(3);
    expect(out.contacts.map((c) => c.value).sort()).toEqual(["+919876543210", "info@acme.in"]);
  });
});

describe("pagesFromSitemap", () => {
  it("keeps company pages and drops articles, products and nested sitemaps", () => {
    const xml = ["https://acme.in/contact", "https://acme.in/blog/about-hiring", "https://acme.in/products/x1", "https://acme.in/sitemap-2.xml"].map((u) => `<url><loc> ${u} </loc></url>`).join("");
    expect(pagesFromSitemap(xml)).toEqual(["https://acme.in/contact"]);
  });
});
