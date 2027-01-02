import type { Metadata } from "next";
import { guidePath, type Guide } from "@/lib/guides";
import { SITE } from "@/lib/site";

const size = { width: 1200, height: 630 };
/** Plain files, so apps that build a link preview get the picture at once. */
export const OG_IMAGE = { url: "/og.png", alt: "Joblessly: stop applying, start calling. Find the HR emails and phone numbers companies publish.", ...size };
export const INVITE_IMAGE = { url: "/invite.png", alt: "Joblessly: stop applying, start calling. A laptop shows the HR email, careers email and office phone found for a company.", ...size };

/** Search and share tags for one public page. Without its own, a page is shared as if it were the home page. */
export function pageMeta({ path, title, description, image = OG_IMAGE }: { path: string; title: string; description: string; image?: typeof OG_IMAGE }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", locale: "en_IN", siteName: SITE.name, url: path, title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export function guideMeta(guide: Guide): Metadata {
  const meta = pageMeta({ path: guidePath(guide), title: guide.title, description: guide.description });
  return { ...meta, openGraph: { ...meta.openGraph, type: "article", publishedTime: guide.published, modifiedTime: guide.updated } };
}
