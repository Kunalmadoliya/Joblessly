import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BoardArt, DraftArt, RemindArt, ScanArt, SendArt } from "@/components/landing/art";
import { HeroDemo } from "@/components/landing/hero-demo";
import { PlanCards } from "@/components/landing/plan-cards";
import { CtaButton, FaqList, Heading, LandingShell, faqLd, type QA } from "@/components/landing/shell";
import { ShareButton } from "@/components/share";
import { cx } from "@/components/ui";
import { PLANS } from "@/lib/billing/plans";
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
    a: "For mail we sort: the sender, the subject and Gmail's one-line preview. Full messages aren't stored, though AI may read one once to tell what it is. Disconnect Gmail and we delete the mail data we kept.",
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
      <Steps />
      <Features />
      <Privacy />
      <Pricing />
      <section className="px-5 pt-32 md:pt-44">
        <Heading id="faq" lines={["Questions, answered."]} />
        <FaqList items={FAQ} />
      </section>
      <Closing />
    </LandingShell>
  );
}

function Hero() {
  return (
    <section className="px-5 pt-16 md:pt-24">
      <div className="mx-auto max-w-4xl text-center">
        <p className="mx-auto inline-flex items-center gap-3 whitespace-nowrap rounded-full bg-sheet py-2 pl-2 pr-5 text-[13px] sm:text-[14px] font-medium">
          <span className="flex -space-x-2.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <Image key={n} src={`/people/${n}.jpg`} alt="" width={34} height={34} className="size-7 rounded-full sm:size-[34px] border-2 border-sheet object-cover" />
            ))}
          </span>
          Talk to people, not portals
        </p>
        <h1 className="hero-type mt-10 text-[clamp(3rem,8vw,6rem)]">
          Stop applying.{" "}
          <span className="block">
            Start <span className="ld-case">calling.</span>
          </span>
        </h1>
        <p className="mx-auto mt-10 max-w-[40ch] text-[clamp(1.1rem,1.6vw,1.3rem)] leading-relaxed text-muted">Find the HR emails and phone numbers companies publish. Reach a real person today.</p>
        <div className="mt-10">
          <CtaButton href="/sign-up">Get started free</CtaButton>
        </div>
      </div>
      <div className="mt-24 md:mt-28">
        <HeroDemo />
      </div>
    </section>
  );
}

function Steps() {
  const steps = [
    ["Type a company", "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 20 20"],
    ["Get its HR contacts", "M4 5h16v14H4zM9 10.5a1.8 1.8 0 1 0 0-.1M6.5 16c.4-2 4.6-2 5 0M15 10h2.5M15 14h2.5"],
    ["Call or email", "M4 5h16v11H11l-4 4v-4H4zM8.5 10.5h7"],
  ];
  return (
    <section className="mx-auto max-w-[1000px] px-5 pt-36 md:pt-48">
      <Heading id="how" lines={["From a company name", "to a real conversation."]} />
      <ol className="mt-16 grid gap-12 sm:grid-cols-3 sm:gap-6">
        {steps.map(([t, path], i) => (
          <li key={t} className="reveal relative text-center">
            {i > 0 && <span aria-hidden className="absolute right-[calc(50%+64px)] top-11 hidden h-0.5 w-[calc(100%-104px)] rounded-full bg-line-strong sm:block" />}
            <span aria-hidden className="mx-auto grid size-[88px] place-items-center rounded-[30px] bg-brand text-on-brand">
              <svg viewBox="0 0 24 24" className="size-9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={path} /></svg>
            </span>
            <h3 className="mt-6 text-[20px] font-semibold tracking-tight">{t}</h3>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Feature({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  return (
    <article className={cx("reveal flex flex-col overflow-hidden rounded-[36px] bg-sheet", className)}>
      <div className="h-[290px]">{children}</div>
      <h3 className="px-8 pb-8 text-balance text-center text-[20px] font-semibold tracking-tight">{title}</h3>
    </article>
  );
}

function Features() {
  return (
    <section className="mx-auto max-w-[1180px] px-5 pt-36 md:pt-48">
      <Heading id="features" lines={["More than a contact list."]} />
      <div className="mt-16 grid gap-5 md:grid-cols-6">
        <Feature className="md:col-span-4" title="Reads the company's site for you"><ScanArt /></Feature>
        <Feature className="md:col-span-2" title="Drafts from your resume"><DraftArt /></Feature>
        <Feature className="md:col-span-2" title="Sends from your Gmail"><SendArt /></Feature>
        <Feature className="md:col-span-2" title="Reminds you to call back"><RemindArt /></Feature>
        <Feature className="md:col-span-2" title="Tracks every company"><BoardArt /></Feature>
      </div>
    </section>
  );
}

function Privacy() {
  const cols = [
    ["Public pages only", "Contacts companies publish themselves."],
    ["You press send", "Every email waits for your OK."],
    ["Disconnect anytime", "We delete the mail data we kept."],
  ];
  return (
    <section className="mx-auto max-w-[1000px] px-5 pt-36 md:pt-48">
      <Heading id="privacy" lines={["Nothing goes out without you."]} />
      <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line-strong">
        {cols.map(([t, d]) => (
          <div key={t} className="reveal px-6 text-center">
            <h3 className="text-[19px] font-semibold tracking-tight">{t}</h3>
            <p className="mt-2 text-[15.5px] text-muted">{d}</p>
          </div>
        ))}
      </div>
      <p className="mt-12 text-center text-[15px]">
        <Link href="/privacy" className="font-semibold text-brand underline-offset-4 hover:underline">Read exactly what we keep</Link>
      </p>
    </section>
  );
}

function Pricing() {
  return (
    <section className="mx-auto max-w-[1180px] px-5 pt-36 md:pt-48">
      <Heading id="pricing" lines={["Start free. Pay when it works."]} />
      <div className="mt-14">
        <PlanCards />
      </div>
      <p className="mt-10 text-center text-[15px]">
        <Link href="/pricing" className="font-semibold text-brand underline-offset-4 hover:underline">See everything in each plan</Link>
      </p>
    </section>
  );
}

function Closing() {
  return (
    <section className="relative isolate mt-28 overflow-clip px-5 pb-10 pt-36 text-center md:mt-36 md:pt-44">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,transparent,#000_30%,#000_60%,transparent)]">
        <div className="absolute left-1/2 top-16 h-[1400px] w-[2600px] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-brand)_7%,transparent)_70%,color-mix(in_srgb,var(--color-brand)_30%,transparent)_93%,transparent)] blur-2xl" />
      </div>
      <h2 className="hero-type reveal mx-auto max-w-3xl text-[clamp(2.6rem,6.5vw,4.8rem)]">
        Your next job is <span className="block">one call away.</span>
      </h2>
      <div className="reveal mt-10 flex flex-col items-center gap-3">
        <CtaButton href="/sign-up">Start finding contacts</CtaButton>
        <ShareButton label="or send it to a friend" tone="ghost" className="h-auto px-2 py-1 text-[14px] font-medium text-muted" />
      </div>
    </section>
  );
}
