import type { Metadata } from "next";
import { CreditUnitsTable } from "@/components/credit-units";
import { PlanCards } from "@/components/landing/plan-cards";
import { FaqList, Heading, LandingShell, faqLd, type QA } from "@/components/landing/shell";
import { PASS_DAYS, PLANS, PLAN_INCLUDES } from "@/lib/billing/plans";
import { SITE } from "@/lib/site";

const title = "Pricing: free to start, passes from ₹199";
const description = `Find HR emails and phone numbers free, with no card. ${PASS_DAYS}-day passes: Student ${PLANS.student.priceLabel}, Pro ${PLANS.pro.priceLabel}, Power ${PLANS.power.priceLabel}. They never auto-renew.`;

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/pricing" },
  openGraph: { type: "website", locale: "en_IN", siteName: SITE.name, url: "/pricing", title, description, images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title, description, images: ["/twitter-image"] },
};

const FAQ: QA[] = [
  { q: "Do passes renew on their own?", a: `No. A pass lasts ${PASS_DAYS} days and then ends. You are never charged again unless you buy another.` },
  { q: "Do I need a card to start?", a: "No. Free credits are added when you sign up. They are given once and don't reset." },
  { q: "What is always free?", a: "Sending emails from your own Gmail, up to your plan's daily limit, plus logging calls and call-back reminders." },
];

export default function PricingPage() {
  const crumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: SITE.name, item: SITE.url },
      { "@type": "ListItem", position: 2, name: "Pricing", item: `${SITE.url}/pricing` },
    ],
  };
  return (
    <LandingShell jsonLd={[crumbs, faqLd(FAQ)]}>
      <section className="mx-auto max-w-[1180px] px-5 pt-14 md:pt-20">
        <h1 className="hero-type text-center text-[clamp(2.4rem,5.4vw,4.2rem)]">Start free. Pay when it works.</h1>
        <div className="mt-12">
          <PlanCards full />
        </div>
        <p className="mt-8 text-center text-[15px] text-muted">
          <span className="font-semibold text-ink">On every plan:</span> {PLAN_INCLUDES.join(", ")}.
        </p>
      </section>
      <section className="mx-auto max-w-[1000px] px-5 pt-28 md:pt-36">
        <Heading lines={["What uses a credit"]} />
        <div className="reveal mt-12 rounded-[32px] bg-sheet p-6 md:p-9">
          <CreditUnitsTable />
        </div>
      </section>
      <section className="px-5 pt-28 md:pt-36">
        <Heading lines={["Before you pay"]} />
        <FaqList items={FAQ} />
      </section>
    </LandingShell>
  );
}
