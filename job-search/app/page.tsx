import type { Metadata } from "next";
import { Suspense } from "react";
import { Features } from "@/components/landing/features";
import { HeroDemo } from "@/components/landing/hero-demo";
import { LogoMarquee } from "@/components/landing/logo-marquee";
import { PlanCards } from "@/components/landing/plan-cards";
import { CtaButton, FaqList, Heading, LandingShell, faqLd, type QA } from "@/components/landing/shell";
import { ShareButton } from "@/components/share";
import { VerifiedBadge } from "@/components/verified-badge";
import { PLANS } from "@/lib/billing/plans";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { SITE } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: SITE.title },
  description: SITE.description,
  alternates: { canonical: "/" },
};

const FAQ: QA[] = [
  {
    q: "How do I find a company's HR email?",
    a: "Type the company's name. Joblessly reads its contact, careers and about pages and lists every HR email and phone number it publishes, with the page each one came from.",
  },
  {
    q: "What if a company doesn't list an HR email?",
    a: "Joblessly tries common addresses like hr@, careers@ and jobs@ on the company's domain and keeps them only if that domain receives mail. These are always tagged Guessed.",
  },
  {
    q: "Is it free for freshers and students?",
    a: `Yes, to start. You get ${PLANS.free.limits.site} company searches, ${PLANS.free.limits.draft} AI email drafts and ${PLANS.free.limits.resume_scan} resume scans once, with no card. After that, 30-day passes start at ${PLANS.student.priceLabel} and never auto-renew.`,
  },
  {
    q: "Does it send emails without asking me?",
    a: "No. AI writes a draft from your resume. You edit it and press send. It goes out from your own Gmail, so replies land in your inbox.",
  },
  {
    q: "What happens when someone doesn't pick up?",
    a: "Tap “They didn't pick up”, choose when to try again, and Joblessly reminds you with the number ready to dial.",
  },
  {
    q: "What do you keep from my Gmail?",
    a: INBOX_ACCESS
      ? "We keep a copy of the emails you write in Joblessly. We read your mail only if you allow inbox access. Then we keep the sender, subject and preview of the emails we sort, plus the jobs in your alerts. OpenAI helps sort them. Disconnect Gmail any time."
      : "Nothing from your inbox. Joblessly can only send the emails you approve, and it can't read your mail. We keep a copy of the emails you write in Joblessly, and you can delete them when you disconnect Gmail.",
  },
];

export default function Home() {
  const org = { "@type": "Organization", "@id": `${SITE.url}/#org`, name: SITE.name, url: SITE.url, logo: `${SITE.url}/pwa-icon/512` };
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@graph": [
        org,
        { "@type": "WebSite", "@id": `${SITE.url}/#website`, name: SITE.name, url: SITE.url, inLanguage: "en-IN", publisher: { "@id": org["@id"] } },
        {
          "@type": "SoftwareApplication",
          name: SITE.name,
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          inLanguage: "en-IN",
          description: SITE.description,
          url: SITE.url,
          image: `${SITE.url}/opengraph-image`,
          publisher: { "@id": org["@id"] },
          audience: { "@type": "Audience", audienceType: "Freshers, students, freelancers and career switchers in India" },
          offers: Object.values(PLANS).map((p) => ({ "@type": "Offer", name: p.name, price: p.pricePaise / 100, priceCurrency: "INR", availability: "https://schema.org/InStock", url: `${SITE.url}/pricing` })),
        },
      ],
    },
    faqLd(FAQ),
  ];

  return (
    <LandingShell jsonLd={jsonLd}>
      <Hero />
      <section className={SECTION}>
        <Heading id="features" title="More than a contact list" sub="Try it. Everything here works." />
        <Suspense>
          <Features />
        </Suspense>
      </section>
      <section className={SECTION}>
        <Heading id="pricing" title="Start free. Pay when it works." />
        <div className="mt-11">
          <PlanCards />
        </div>
      </section>
      <section className={SECTION}>
        <Heading id="faq" title="Questions, answered" />
        <FaqList items={FAQ} />
      </section>
      <Closing />
    </LandingShell>
  );
}

const SECTION = "mx-auto max-w-[1180px] px-4 pt-20 sm:px-5 sm:pt-24 md:pt-[140px]";

function Hero() {
  return (
    <section className="px-4 pt-8 sm:px-5 sm:pt-12 md:pt-16">
      <div className="text-center">
        <VerifiedBadge pill className="rise-sm mb-6 sm:mb-7" />
        <h1 className="hero-type rise-sm text-[clamp(3rem,7.4vw,4.75rem)] [--i:1]">
          Stop applying.{" "}
          <span className="block">
            Start <span className="ld-case">calling.</span>
          </span>
        </h1>
        <p className="mx-auto rise-sm mt-6 max-w-[48ch] text-balance text-[18px] leading-relaxed text-muted [--i:2] sm:text-[20px]">Find the HR emails and phone numbers companies publish, and reach a real person today.</p>
        <div className="rise-sm mt-8 [--i:3]">
          <CtaButton href="/sign-up">Get started free</CtaButton>
        </div>
        <div className="rise-sm mt-10 sm:mt-12 [--i:4]">
          <p className="text-balance text-[16px] text-muted">Works with any company. Pick one to try it.</p>
          <Suspense>
            <LogoMarquee />
          </Suspense>
        </div>
      </div>
      <div className="rise-sm mt-8 sm:mt-14 [--i:5] md:mt-[72px]">
        {/* Each demo hydrates on its own, so none of them holds up the page. */}
        <Suspense>
          <HeroDemo />
        </Suspense>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="px-5 pt-20 sm:pt-28 text-center md:pt-[150px]">
      <h2 className="hero-type reveal text-[clamp(2.6rem,6vw,4rem)]">
        Your next job is <span className="block">one call away.</span>
      </h2>
      <div className="reveal mt-8 flex flex-col items-center gap-3">
        <CtaButton href="/sign-up">Start finding contacts</CtaButton>
        <ShareButton label="or send it to a friend" tone="ghost" className="h-auto px-2 py-1 text-[16px] font-medium text-muted" />
      </div>
    </section>
  );
}
