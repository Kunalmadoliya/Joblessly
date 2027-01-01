import type { Metadata } from "next";
import { guidePath, type Guide } from "@/lib/guides";
import { SITE } from "@/lib/site";

/** Search and share tags for one public page. Without its own, a page is shared as if it were the home page. */
export function pageMeta({ path, title, description }: { path: string; title: string; description: string }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", locale: "en_IN", siteName: SITE.name, url: path, title, description, images: ["/opengraph-image"] },
    twitter: { card: "summary_large_image", title, description, images: ["/twitter-image"] },
  };
}

export function guideMeta(guide: Guide): Metadata {
  const meta = pageMeta({ path: guidePath(guide), title: guide.title, description: guide.description });
  return { ...meta, openGraph: { ...meta.openGraph, type: "article", publishedTime: guide.published, modifiedTime: guide.updated } };
}
