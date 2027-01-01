import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { GUIDES, guidePath } from "@/lib/guides";

describe("guides", () => {
  const urls = sitemap().map((e) => e.url);

  it.each(Object.values(GUIDES))("$slug has a page, a sitemap entry and tags that fit in search results", (g) => {
    expect(existsSync(`app/guides/${g.slug}/page.tsx`)).toBe(true);
    expect(urls.some((u) => u.endsWith(guidePath(g)))).toBe(true);
    expect(g.title.length).toBeLessThanOrEqual(60);
    expect(g.description.length).toBeLessThanOrEqual(160);
  });
});
