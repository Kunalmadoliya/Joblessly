import { Inter_Tight } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark, cx } from "@/components/ui";
import { FooterAuthLink } from "./auth-links";
import { LandingNav } from "./nav";
import "./landing.css";

const heroFont = Inter_Tight({ subsets: ["latin"], weight: "600", variable: "--font-hero" });

export function LandingShell({ jsonLd, children }: { jsonLd: unknown; children: ReactNode }) {
  return (
    <div className={cx("landing relative flex-1 overflow-x-clip", heroFont.variable)}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <LandingNav />
      <main>{children}</main>
      <Footer />
    </div>
  );
}

export function CtaButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex h-[54px] items-center rounded-full bg-brand px-8 text-[17px] font-medium text-on-brand transition-[background-color,transform] duration-150 hover:bg-brand-soft active:scale-[0.97]">
      {children}
    </Link>
  );
}

export function Heading({ id, title, sub }: { id?: string; title: string; sub?: string }) {
  return (
    <div id={id} className="reveal mx-auto max-w-3xl scroll-mt-28 text-center">
      <h2 className="hero-type text-[clamp(1.9rem,1.4rem+2.3vw,3rem)]">{title}</h2>
      {sub && <p className="mt-4 text-[18px] text-muted">{sub}</p>}
    </div>
  );
}

export type QA = { q: string; a: string };

export const faqLd = (items: QA[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
});

export function FaqList({ items }: { items: QA[] }) {
  return (
    <div className="reveal mx-auto mt-11 max-w-[800px] divide-y divide-line overflow-hidden rounded-[18px] border border-line bg-sheet">
      {items.map((f) => (
        <details key={f.q} name="faq" className="faq group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-6 px-5 py-5 text-[17px] font-medium sm:px-7">
            {f.q}
            <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-muted transition-transform duration-300 ease-[var(--ease-out)] group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="m4 6 4 4 4-4" />
            </svg>
          </summary>
          <p className="max-w-[64ch] px-5 pb-6 text-[16px] leading-relaxed text-muted sm:px-7">{f.a}</p>
        </details>
      ))}
    </div>
  );
}

function Footer() {
  const links = [
    ["Pricing", "/pricing"],
    ["Guides", "/guides"],
    ["FAQ", "/#faq"],
    ["Privacy", "/privacy"],
    ["Terms", "/terms"],
  ];
  return (
    <footer className="mx-auto flex max-w-[1180px] flex-col gap-5 px-5 pb-10 pt-20 sm:pt-28 text-[15.5px] text-muted md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-3">
        <Wordmark className="text-[21px] text-ink" />
        <span className="text-[14.5px]">&copy; Joblessly</span>
      </div>
      <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 max-sm:gap-y-0 max-sm:*:py-2.5">
        {links.map(([l, h]) => (
          <Link key={h} href={h} className="transition-colors hover:text-ink">{l}</Link>
        ))}
        <FooterAuthLink />
      </nav>
    </footer>
  );
}
