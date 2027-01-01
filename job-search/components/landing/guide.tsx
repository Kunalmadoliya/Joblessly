import Link from "next/link";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { PLANS } from "@/lib/billing/plans";
import { GUIDES, guidePath, type Guide } from "@/lib/guides";
import { SITE } from "@/lib/site";
import { CtaButton, LandingShell } from "./shell";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function GuidePage({ guide, answer, sections, children }: { guide: Guide; answer: ReactNode; sections: [id: string, label: string][]; children: ReactNode }) {
  const url = `${SITE.url}${guidePath(guide)}`;
  const org = { "@type": "Organization", "@id": `${SITE.url}/#org`, name: SITE.name, url: SITE.url, logo: `${SITE.url}/pwa-icon/512` };
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: guide.title,
      description: guide.description,
      image: `${SITE.url}/opengraph-image`,
      datePublished: guide.published,
      dateModified: guide.updated,
      inLanguage: "en-IN",
      mainEntityOfPage: url,
      author: org,
      publisher: org,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: SITE.name, item: SITE.url },
        { "@type": "ListItem", position: 2, name: "Guides", item: `${SITE.url}/guides` },
        { "@type": "ListItem", position: 3, name: guide.title, item: url },
      ],
    },
  ];
  const others = Object.values(GUIDES).filter((g) => g.slug !== guide.slug);

  return (
    <LandingShell jsonLd={jsonLd}>
      <article className="mx-auto max-w-[720px] px-4 pt-8 sm:px-5 md:pt-14">
        <nav aria-label="Breadcrumb" className="text-[15px] text-muted">
          <Link href="/guides" className="inline-flex items-center gap-1.5 py-2 hover:text-ink">
            <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m10 3.5-4.5 4.5 4.5 4.5" /></svg>
            All guides
          </Link>
        </nav>
        <h1 className="hero-type mt-3 text-[clamp(2.1rem,1.5rem+2.6vw,3.1rem)]">{guide.title}</h1>
        <p className="mt-4 text-[15px] text-muted">
          By Joblessly. Updated <time dateTime={guide.updated}>{day(guide.updated)}</time>.
        </p>
        <div className="mt-7 rounded-[18px] bg-brand-tint p-5 text-[17px] leading-relaxed sm:p-6">
          <p className="font-semibold">Short answer</p>
          <p className="mt-1.5">{answer}</p>
        </div>
        <nav aria-label="On this page" className="mt-7 border-y border-line py-4">
          <p className="text-[15px] font-semibold">On this page</p>
          <ol className="mt-1 text-[16px] sm:columns-2 sm:gap-8">
            {sections.map(([id, label]) => (
              <li key={id} className="break-inside-avoid">
                <a href={`#${id}`} className="block py-2 text-brand-soft underline-offset-4 hover:underline">{label}</a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="guide">{children}</div>
      </article>

      <section className="mx-auto max-w-[720px] px-4 pt-16 sm:px-5">
        <div className="rounded-[22px] border border-line bg-sheet p-6 text-center sm:p-9">
          <h2 className="text-[22px] font-semibold leading-snug">Let Joblessly do the looking</h2>
          <p className="mx-auto mb-6 mt-2 max-w-[46ch] text-[16px] leading-relaxed text-muted">
            Type a company’s name. It reads the company’s own pages and lists the HR emails and phone numbers it finds. Your first {PLANS.free.limits.site} searches are free, with no card.
          </p>
          <CtaButton href="/sign-up">Try it free</CtaButton>
        </div>
        <h2 className="mt-14 text-[22px] font-semibold">Read next</h2>
        <GuideList guides={others} />
      </section>
    </LandingShell>
  );
}

export function GuideList({ guides }: { guides: Guide[] }) {
  return (
    <ul className="mt-4 divide-y divide-line border-y border-line">
      {guides.map((g) => (
        <li key={g.slug}>
          <Link href={guidePath(g)} className="group flex items-center gap-4 py-5">
            <span className="min-w-0 flex-1">
              <span className="block text-[18px] font-medium leading-snug group-hover:text-brand">{g.title}</span>
              <span className="mt-1 block text-[15.5px] leading-relaxed text-muted">{g.summary}</span>
            </span>
            <svg viewBox="0 0 24 24" className="size-5 shrink-0 text-muted" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A script or email to copy. Words in [brackets] are for the reader to replace. */
export function Template({ title, subject, copy = true, children }: { title: string; subject?: string; copy?: boolean; children: string }) {
  const body = children.trim();
  return (
    <figure className="my-6 overflow-hidden rounded-[16px] border border-line bg-sheet">
      <figcaption className="flex items-center justify-between gap-3 border-b border-line py-2.5 pl-4 pr-2.5 sm:pl-5">
        <span className="text-[15px] font-semibold">{title}</span>
        {copy && <CopyButton label={title} text={subject ? `Subject: ${subject}\n\n${body}` : body} />}
      </figcaption>
      <div className="px-4 py-4 text-[16px] leading-relaxed sm:px-5">
        {subject && <p className="mb-3 border-b border-line pb-3"><span className="text-muted">Subject: </span>{subject}</p>}
        <p className="whitespace-pre-line">{body}</p>
      </div>
    </figure>
  );
}

/** Pairs that would be a table on a wide screen. Each one stacks on a phone, where `labels` repeats the headings if the pair is unclear without them. */
export function Pairs({ head, rows, labels = false }: { head: [string, string]; rows: [ReactNode, ReactNode][]; labels?: boolean }) {
  const label = (i: 0 | 1) => labels && <span className="block text-[14.5px] font-normal text-muted sm:hidden">{head[i]}</span>;
  return (
    <div className="my-6">
      <div aria-hidden className="hidden grid-cols-[2fr_3fr] gap-6 pb-2 text-[14.5px] text-muted sm:grid">
        <span>{head[0]}</span>
        <span>{head[1]}</span>
      </div>
      <dl className="divide-y divide-line border-y border-line text-[16px] leading-relaxed">
        {rows.map(([a, b], i) => (
          <div key={i} className="grid gap-x-6 gap-y-1 py-3.5 sm:grid-cols-[2fr_3fr]">
            <dt className="font-medium">{label(0)}{a}</dt>
            <dd className="text-ink-soft">{label(1)}{b}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ScamNote() {
  return (
    <p>
      A real employer never asks you to pay for a job, an interview or an offer letter. If someone asks for a registration fee, a deposit or an OTP, stop. In India you can report it at{" "}
      <a href="https://cybercrime.gov.in" target="_blank" rel="noopener">cybercrime.gov.in</a> or by calling 1930.
    </p>
  );
}
