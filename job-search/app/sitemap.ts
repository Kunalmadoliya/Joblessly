import type { MetadataRoute } from "next";
import { GUIDES, guidePath } from "@/lib/guides";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  // Change this when the public pages change. Search engines ignore dates that are always today.
  const lastModified = new Date("2027-01-01");
  return [
    { url: SITE.url, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE.url}/pricing`, lastModified, changeFrequency: "monthly", priority: 0.9 },
    { url: `${SITE.url}/guides`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    ...Object.values(GUIDES).map((g) => ({ url: `${SITE.url}${guidePath(g)}`, lastModified: new Date(g.updated), changeFrequency: "monthly" as const, priority: 0.8 })),
    { url: `${SITE.url}/sign-up`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE.url}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE.url}/terms`, lastModified, changeFrequency: "yearly", priority: 0.3 },
  ];
}
