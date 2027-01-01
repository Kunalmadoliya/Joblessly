import { GuideList } from "@/components/landing/guide";
import { LandingShell } from "@/components/landing/shell";
import { GUIDES } from "@/lib/guides";
import { pageMeta } from "@/lib/page-meta";
import { SITE } from "@/lib/site";

const title = "Job search guides for freshers";

export const metadata = pageMeta({
  path: "/guides",
  title,
  description: "Free guides for freshers in India: find a company’s HR email, call HR, write a cold email and follow up. With scripts and templates to copy.",
});

export default function GuidesPage() {
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: SITE.name, item: SITE.url },
      { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE.url}/guides` },
    ],
  };
  return (
    <LandingShell jsonLd={crumbs}>
      <section className="mx-auto max-w-[720px] px-4 pt-10 sm:px-5 md:pt-16">
        <h1 className="hero-type text-[clamp(2.1rem,1.5rem+2.6vw,3.1rem)]">{title}</h1>
        <p className="mt-4 text-[18px] leading-relaxed text-muted">How to reach a real person at a company, from finding the email to following up.</p>
        <div className="mt-9">
          <GuideList guides={Object.values(GUIDES)} />
        </div>
      </section>
    </LandingShell>
  );
}
