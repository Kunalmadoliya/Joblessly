import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { CreditUnitsTable } from "@/components/credit-units";
import { ShareButton } from "@/components/share";
import { ButtonLink, Wordmark, cx } from "@/components/ui";
import { PLAN_INCLUDES, PLANS, planPoints } from "@/lib/billing/plans";
import { SITE } from "@/lib/site";

const FAQ = [
  {
    q: "What is Joblessly?",
    a: "A job-search tool for freshers, students and career switchers in India. Type a company and get the phone numbers and HR emails it publishes. Then email from your own Gmail, or call, and get reminded to call back.",
  },
  {
    q: "Where do the phone numbers and emails come from?",
    a: "Only from pages the company publishes itself: contact, careers, about. Joblessly follows each site's robots.txt and shows you the page every number came from.",
  },
  {
    q: "What if a company doesn't list an HR email?",
    a: "Joblessly tries hr@, careers@, jobs@ and info@ on the company's domain and keeps them only if that domain actually receives mail. Guesses are always tagged Guessed.",
  },
  {
    q: "Does it send emails without asking me?",
    a: "Never. AI writes a draft from your resume. You edit it and press send. It goes out from your own Gmail, so replies land in your inbox.",
  },
  {
    q: "What happens when someone doesn't pick up?",
    a: "Tap “Didn't pick up”, choose when to try again (15 minutes, an hour, tomorrow morning) and Joblessly reminds you with the number ready to dial.",
  },
  {
    q: "Do you save my Gmail?",
    a: "No. Your emails stay in Gmail. For the mail we sort, we keep only the sender, the subject and Gmail's one-line preview. Disconnect Gmail in Settings and that is deleted too.",
  },
  {
    q: "How do credits work?",
    a: "Free gives you 10 company searches, 3 AI email drafts and 2 resume scans, one time. Sending emails and seeing phone numbers are always free. For more, get a 30-day pass: Student ₹199, Pro ₹499 or Power ₹999. Passes never auto-renew.",
  },
  {
    q: "How is this different from job portals?",
    a: "Portals put you in a queue behind an ATS filter. Joblessly skips the queue: it gets you to a person at the company, by email or by phone.",
  },
];

export default function Home() {
  const org = { "@type": "Organization", "@id": `${SITE.url}/#org`, name: SITE.name, url: SITE.url, logo: `${SITE.url}/pwa-icon/512` };
  const site = { "@type": "WebSite", "@id": `${SITE.url}/#website`, name: SITE.name, url: SITE.url, inLanguage: "en-IN", publisher: { "@id": org["@id"] } };
  const jsonLd = {
    "@context": "https://schema.org",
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
    offers: Object.values(PLANS).map((p) => ({
      "@type": "Offer",
      name: p.name,
      price: p.pricePaise / 100,
      priceCurrency: "INR",
      availability: "https://schema.org/InStock",
      url: `${SITE.url}/sign-up`,
    })),
  };
  const graph = { "@context": "https://schema.org", "@graph": [org, site] };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <div className="flex-1 overflow-x-clip">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([graph, jsonLd, faqLd]) }} />
      <Nav />
      <main>
        <Hero />
        <Steps />
        <Features />
        <Privacy />
        <Pricing />
        <Faq />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}

/* ---------- shared bits ---------- */

function Heading({ id, lines, sub, className }: { id?: string; lines: [string, string]; sub?: string; className?: string }) {
  return (
    <div className={cx("reveal mx-auto max-w-3xl text-center", className)}>
      <h2 id={id} className="display text-[clamp(2rem,4.4vw,3.4rem)]">
        {lines[0]}
        <span className="block text-muted">{lines[1]}</span>
      </h2>
      {sub && <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-muted">{sub}</p>}
    </div>
  );
}

function SoftCard({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("reveal rounded-[24px] border border-line bg-paper/60 p-6 md:p-7", className)}>{children}</div>;
}

function Tag({ kind }: { kind: "Official" | "Web" | "Guessed" }) {
  const cls = { Official: "bg-brand-tint text-brand", Web: "chip text-ink-soft", Guessed: "border border-dashed border-line-strong text-muted" }[kind];
  return <span className={cx("inline-flex h-6 items-center rounded-md px-2 text-[11.5px] font-medium", cls)}>{kind}</span>;
}

const Check = () => (
  <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m5 10.5 3.2 3L15 7" />
  </svg>
);

/* ---------- nav ---------- */

function Nav() {
  const links = [
    ["How it works", "#how"],
    ["Features", "#features"],
    ["Pricing", "#pricing"],
    ["FAQ", "#faq"],
  ];
  return (
    <div className="sticky top-3 z-30 px-3">
      <header className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 rounded-full border border-line bg-sheet/80 pl-5 pr-2 shadow-[0_10px_30px_-20px_rgb(16_32_52/0.3)] backdrop-blur-md">
        <Link href="/" aria-label="Joblessly home">
          <Wordmark className="text-[21px]" />
        </Link>
        <nav className="hidden items-center gap-0.5 text-[14px] md:flex" aria-label="Main">
          {links.map(([l, h]) => (
            <a key={h} href={h} className="rounded-full px-3.5 py-2 font-medium text-muted transition-colors hover:text-ink">
              {l}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <Link href="/sign-in" className="rounded-full px-3.5 py-2 text-[14px] font-medium">
            Log in
          </Link>
          <ButtonLink href="/sign-up" className="rounded-full">
            Get started
          </ButtonLink>
        </div>
      </header>
    </div>
  );
}

/* ---------- hero ---------- */

function Hero() {
  return (
    <section className="relative px-5 pt-16 md:pt-24">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[640px] bg-[radial-gradient(60%_50%_at_50%_0%,color-mix(in_srgb,var(--color-brand)_12%,transparent),transparent)]" />
      <div className="mx-auto max-w-3xl text-center">
        <p className="rise mx-auto inline-flex items-center gap-2 rounded-full border border-line bg-sheet px-3.5 py-1.5 text-[13px] font-medium text-muted" style={{ "--i": 0 } as CSSProperties}>
          <span className="size-1.5 rounded-full bg-good" aria-hidden />
          Built for freshers and students in India
        </p>
        <h1 className="display rise mt-7 text-[clamp(2.6rem,7vw,5.2rem)]" style={{ "--i": 1 } as CSSProperties}>
          Stop applying.
          <span className="block text-brand">Start calling.</span>
        </h1>
        <p className="rise mx-auto mt-6 max-w-[46ch] text-[clamp(1.05rem,1.6vw,1.25rem)] leading-relaxed text-muted" style={{ "--i": 2 } as CSSProperties}>
          Joblessly finds the phone numbers and HR emails a company publishes, writes your first email from your resume, and reminds you to call back.
        </p>
        <div className="rise mx-auto mt-9 max-w-lg" style={{ "--i": 3 } as CSSProperties}>
          <form action="/sign-up" className="pill-field flex items-center gap-2 rounded-full border border-line-strong bg-sheet p-1.5 pl-5 shadow-[0_12px_32px_-20px_rgb(16_32_52/0.35)]">
            <label htmlFor="hero-q" className="sr-only">Company name or website</label>
            <input id="hero-q" name="q" placeholder="Type a company you like" className="h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
            <button className="h-11 shrink-0 rounded-full bg-brand px-5 text-[14px] font-semibold text-on-brand transition-[background-color,transform] duration-150 hover:bg-brand-soft active:scale-[0.97]">
              Find contacts
            </button>
          </form>
          <p className="mt-3 text-[13px] text-muted">Free to start. No card. Emails go from your own Gmail.</p>
        </div>
      </div>

      <div className="rise mx-auto mt-16 max-w-5xl md:mt-20" style={{ "--i": 4 } as CSSProperties}>
        <Laptop>
          <AppMock />
        </Laptop>
      </div>
    </section>
  );
}

function Laptop({ children }: { children: ReactNode }) {
  return (
    <div aria-hidden className="relative">
      <div className="mx-auto w-[92%] rounded-t-[22px] border border-line-strong bg-[#0f1216] p-[1.4%] pb-[1.8%] shadow-[0_50px_100px_-50px_rgb(16_32_52/0.55)]">
        <div className="mx-auto mb-[1%] size-1.5 rounded-full bg-white/20" />
        <div className="overflow-hidden rounded-[6px] bg-canvas">{children}</div>
      </div>
      <div className="relative mx-auto h-4 rounded-b-[18px] bg-gradient-to-b from-[#d9dee4] to-[#aeb6bf] shadow-[0_18px_30px_-18px_rgb(16_32_52/0.6)] dark:from-[#3a424b] dark:to-[#1f252b]">
        <div className="absolute left-1/2 top-0 h-1.5 w-[14%] -translate-x-1/2 rounded-b-lg bg-black/15" />
      </div>
    </div>
  );
}

function AppMock() {
  const emails: [string, string, "Official" | "Guessed", number][] = [
    ["careers@kestrel-logistics.in", "Hiring", "Official", 75],
    ["priya.n@kestrel-logistics.in", "—", "Official", 55],
    ["hr@kestrel-logistics.in", "Hiring", "Guessed", 45],
  ];
  return (
    <div className="grid grid-cols-[150px_minmax(0,1fr)] text-left text-[11px] md:grid-cols-[190px_minmax(0,1fr)] md:text-[12.5px]">
      <aside className="hidden border-r border-line bg-rail p-4 sm:block">
        <Wordmark className="text-[15px]" />
        <ul className="mt-5 space-y-1 font-medium text-muted">
          {["Home", "Board", "Inbox", "Directory", "Emails"].map((x, i) => (
            <li key={x} className={cx("rounded-lg px-2.5 py-1.5", i === 0 && "bg-paper text-ink")}>
              {x}
            </li>
          ))}
        </ul>
      </aside>
      <div className="col-span-2 p-4 sm:col-span-1 md:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="display text-[18px] md:text-[24px]">Kestrel Logistics</p>
            <p className="text-muted">kestrel-logistics.in · 9 pages read</p>
          </div>
          <span className="rounded-full bg-brand px-3 py-1.5 font-semibold text-on-brand">To call</span>
        </div>
        <div className="mt-4 grid gap-3 md:mt-5 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="rounded-xl border border-line p-3 md:p-4">
            <p className="font-semibold">Phone numbers</p>
            <div className="mt-3 flex items-center justify-between gap-2">
              <div>
                <p className="tabular text-[13px] font-semibold md:text-[15px]">+91 98765 43210</p>
                <p className="mt-1 flex items-center gap-1.5 text-muted">
                  <span className="font-semibold text-brand">Mobile</span> <Tag kind="Official" />
                </p>
              </div>
              <span className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-on-brand">Call</span>
            </div>
            <div className="mt-3 rounded-lg bg-sun/70 p-2.5">
              <p className="font-semibold">Call back at 2:20 pm</p>
              <p className="text-muted">They didn&rsquo;t pick up</p>
            </div>
          </div>
          <div className="rounded-xl border border-line p-3 md:p-4">
            <p className="font-semibold">Emails</p>
            <ul className="mt-2 divide-y divide-line">
              {emails.map(([e, t, k, s]) => (
                <li key={e} className="flex items-center justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{e}</span>
                    <span className="text-muted">{t}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <Tag kind={k} />
                    <span className="tabular w-5 font-semibold">{s}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="mt-3 rounded-xl border border-line p-3 md:p-4">
          <p className="text-muted">To careers@kestrel-logistics.in</p>
          <p className="mt-1 font-semibold">Backend fresher who ships freight APIs</p>
          <p className="mt-1 text-muted">Hi, I saw Kestrel is moving shippers off spreadsheets. My final-year project is a tracking API that handles 40k events a day…</p>
          <div className="mt-3 flex items-center gap-2">
            <span className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-on-brand">Send from Gmail</span>
            <span className="text-muted">Drafted by AI. Edit anything.</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- how it works ---------- */

function Steps() {
  return (
    <section id="how" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-28 md:pt-36">
      <Heading lines={["From a company name,", "to a real conversation."]} />
      <div className="mt-14 grid gap-4 md:grid-cols-3">
        <SoftCard>
          <StepHead n={1} t="Type a company." d="Any company you'd like to work at. We find its official website." />
          <div aria-hidden className="mt-6 rounded-2xl border border-line bg-sheet p-4 text-[13px]">
            <div className="flex h-10 items-center rounded-full border border-line-strong px-4 font-semibold">
              Kestrel Logistics<span className="caret" />
            </div>
            <p className="mt-3 flex items-center gap-2 text-muted">
              <span className="grid size-4 place-items-center rounded-full bg-mint text-[10px] text-ink">✓</span>
              Found kestrel-logistics.in
            </p>
          </div>
        </SoftCard>
        <SoftCard>
          <StepHead n={2} t="Get the contacts it publishes." d="Phones and HR emails from its own pages, each tagged with where it came from." />
          <ul aria-hidden className="mt-6 divide-y divide-line rounded-2xl border border-line bg-sheet px-4 text-[13px]">
            {[
              ["+91 98765 43210", "Official"],
              ["careers@kestrel…", "Official"],
              ["hr@kestrel…", "Guessed"],
            ].map(([v, k]) => (
              <li key={v} className="flex items-center justify-between gap-2 py-2.5">
                <span className="tabular truncate font-semibold">{v}</span>
                <Tag kind={k as "Official" | "Guessed"} />
              </li>
            ))}
          </ul>
        </SoftCard>
        <SoftCard>
          <StepHead n={3} t="Email. Or call." d="Send an AI-drafted email from your Gmail, or dial. No answer? Get a call-back reminder." />
          <div aria-hidden className="mt-6 space-y-2 rounded-2xl border border-line bg-sheet p-4 text-[13px]">
            <div className="flex gap-2">
              <span className="flex h-9 flex-1 items-center justify-center rounded-full bg-brand font-semibold text-on-brand">Send from Gmail</span>
              <span className="flex h-9 flex-1 items-center justify-center rounded-full border border-line-strong font-semibold">Call</span>
            </div>
            <p className="flex items-center gap-2 pt-1 text-muted">
              <span className="ping size-2 rounded-full bg-brand text-brand" />
              Call back in 15 min
            </p>
          </div>
        </SoftCard>
      </div>
    </section>
  );
}

function StepHead({ n, t, d }: { n: number; t: string; d: string }) {
  return (
    <div>
      <span className="grid size-8 place-items-center rounded-full bg-sheet text-[13px] font-semibold text-brand shadow-[inset_0_0_0_1px_var(--color-line)]">{n}</span>
      <h3 className="mt-5 text-[19px] font-semibold tracking-tight">{t}</h3>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{d}</p>
    </div>
  );
}

/* ---------- features ---------- */

function Features() {
  return (
    <section id="features" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-28 md:pt-36">
      <Heading lines={["More than a contact finder.", "Your whole job search, in one place."]} sub="Portals put you in a queue behind an ATS. Joblessly gets you to a person, then keeps track of every company for you." />
      <div className="mt-14 grid gap-4 md:grid-cols-6">
        <SoftCard className="md:col-span-4">
          <FeatureText t="Emails that sound like you" d="Drafted from your resume and a short brief on the company. You edit it, you press send. Nothing goes out without you." />
          <div aria-hidden className="mt-6 rounded-2xl border border-line bg-sheet p-4 text-[13.5px] leading-relaxed">
            <p className="font-semibold">Backend fresher who ships freight APIs</p>
            <p className="mt-1 text-muted">Hi Priya, I saw Kestrel is moving shippers off spreadsheets. My final-year project is a tracking API…</p>
          </div>
        </SoftCard>
        <SoftCard className="md:col-span-2">
          <FeatureText t="Sent from your Gmail" d="From your own address, so replies land in your inbox, not ours." />
          <div aria-hidden className="mt-6 flex h-11 items-center justify-center gap-2 rounded-full bg-brand text-[14px] font-semibold text-on-brand">
            Send from Gmail
            <svg viewBox="0 0 24 24" className="size-4" fill="currentColor"><path d="M2 21 23 12 2 3v7l15 2-15 2z" /></svg>
          </div>
        </SoftCard>
        <SoftCard className="md:col-span-2">
          <FeatureText t="Call-back reminders" d="Nobody picked up? Pick a time and get reminded with the number ready." />
          <div aria-hidden className="mt-6 flex flex-wrap gap-2 text-[13px] font-semibold">
            <span className="rounded-full bg-brand px-3 py-1.5 text-on-brand">In 15 min</span>
            <span className="rounded-full border border-line-strong px-3 py-1.5">In 1 hour</span>
            <span className="rounded-full border border-line-strong px-3 py-1.5">Tomorrow</span>
          </div>
        </SoftCard>
        <SoftCard className="md:col-span-2">
          <FeatureText t="Replies, sorted" d="Interview and assessment replies are labelled. Your board moves on its own." />
          <ul aria-hidden className="mt-6 space-y-2 text-[13px]">
            <li className="flex items-center justify-between rounded-xl border border-line bg-sheet px-3 py-2"><span className="font-semibold">Interview on Thursday?</span><span className="rounded-full bg-mint px-2 py-0.5 text-[11.5px] font-semibold">Interview</span></li>
            <li className="flex items-center justify-between rounded-xl border border-line bg-sheet px-3 py-2"><span className="font-semibold">Your assessment link</span><span className="rounded-full bg-sun px-2 py-0.5 text-[11.5px] font-semibold">Assessment</span></li>
          </ul>
        </SoftCard>
        <SoftCard className="md:col-span-2">
          <FeatureText t="A board for every company" d="To call, Called, Awaiting, Selected. See where each one stands." />
          <div aria-hidden className="mt-6 grid grid-cols-3 gap-2 text-[11.5px] font-semibold text-muted">
            {["To call", "Awaiting", "Selected"].map((c, i) => (
              <div key={c} className="rounded-xl border border-line bg-sheet p-2">
                {c}
                <div className="mt-2 space-y-1.5">
                  {Array.from({ length: 3 - i }).map((_, j) => (
                    <div key={j} className="h-4 rounded bg-paper" />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SoftCard>
        <SoftCard className="md:col-span-6">
          <div className="grid items-center gap-6 md:grid-cols-2">
            <FeatureText t="Autopilot for job alerts" d="Forward your LinkedIn, Naukri or Indeed job alerts. Joblessly finds the contacts for every company in them, so your list fills itself." />
            <div aria-hidden className="flex flex-wrap gap-2 text-[13px] font-semibold">
              {["LinkedIn", "Naukri", "Indeed", "foundit", "Internshala"].map((p) => (
                <span key={p} className="rounded-full border border-line bg-sheet px-3.5 py-2">{p}</span>
              ))}
            </div>
          </div>
        </SoftCard>
      </div>
    </section>
  );
}

function FeatureText({ t, d }: { t: string; d: string }) {
  return (
    <div>
      <h3 className="text-[19px] font-semibold tracking-tight">{t}</h3>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{d}</p>
    </div>
  );
}

/* ---------- privacy ---------- */

function Privacy() {
  const cards = [
    ["Public pages only", "Contacts come from what a company publishes. We follow robots.txt and show the page each one came from."],
    ["You press send", "Every email is a draft until you send it. From your Gmail, never from ours."],
    ["Your Gmail stays yours", "We keep only sender, subject and a one-line preview of mail we sort. Disconnect and it's deleted."],
  ];
  return (
    <section id="privacy" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-28 md:pt-36">
      <Heading lines={["Private by default.", "Nothing happens without you."]} />
      <div className="mt-14 grid gap-4 md:grid-cols-3">
        {cards.map(([t, d], i) => (
          <SoftCard key={t}>
            <span aria-hidden className="grid size-10 place-items-center rounded-xl bg-sheet text-brand shadow-[inset_0_0_0_1px_var(--color-line)]">
              {[
                <path key="a" d="M4 12h16M12 4c2.5 2.7 2.5 13.3 0 16M12 4c-2.5 2.7-2.5 13.3 0 16M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16" />,
                <path key="b" d="M2 21 23 12 2 3v7l15 2-15 2z" />,
                <path key="c" d="M6 11V8a6 6 0 0 1 12 0v3M5 11h14v10H5z" />,
              ].map((p, j) =>
                j === i ? (
                  <svg key={j} viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    {p}
                  </svg>
                ) : null,
              )}
            </span>
            <h3 className="mt-5 text-[19px] font-semibold tracking-tight">{t}</h3>
            <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{d}</p>
          </SoftCard>
        ))}
      </div>
      <p className="reveal mt-6 text-center text-[14px] text-muted">
        <Link href="/privacy" className="font-semibold text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">
          Read exactly what we keep
        </Link>
      </p>
    </section>
  );
}

/* ---------- pricing ---------- */

function Pricing() {
  const items = [
    { plan: PLANS.free, cta: "Start free" },
    { plan: PLANS.student, cta: "Get Student" },
    { plan: PLANS.pro, cta: "Get Pro" },
    { plan: PLANS.power, cta: "Get Power" },
  ];
  return (
    <section id="pricing" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-28 md:pt-36">
      <Heading lines={["Start free.", "Pay only when it works."]} sub="Paid passes last 30 days and never auto-renew. No card to start." />
      <div className="mt-14 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {items.map(({ plan, cta }) => {
          const featured = plan.id === "pro";
          return (
            <article
              key={plan.id}
              className={cx(
                "reveal flex flex-col rounded-[24px] border p-6",
                featured ? "border-brand bg-sheet shadow-[0_0_0_1px_var(--color-brand),0_30px_60px_-36px_rgb(10_114_232/0.55)]" : "border-line bg-paper/60",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold">{plan.name}</h3>
                {featured && <span className="rounded-full bg-brand-tint px-2.5 py-0.5 text-[12px] font-semibold text-brand">Popular</span>}
              </div>
              <p className="display tabular mt-5 text-[44px]">{plan.priceLabel}</p>
              <p className="text-[13.5px] text-muted">{plan.id === "free" ? "One time" : "For 30 days"}</p>
              <ul className="mt-6 flex-1 space-y-2.5 border-t border-line pt-5 text-[14px] leading-snug">
                {planPoints(plan).map((d) => (
                  <li key={d} className="flex gap-2.5">
                    <Check />
                    {d}
                  </li>
                ))}
              </ul>
              <Link
                href={plan.id === "free" ? "/sign-up" : `/sign-up?plan=${plan.id}`}
                className={cx(
                  "mt-7 flex h-11 items-center justify-center rounded-full text-[14.5px] font-semibold transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]",
                  featured ? "bg-brand text-on-brand hover:bg-brand-soft" : "border border-line-strong bg-sheet hover:border-ink/40",
                )}
              >
                {cta}
              </Link>
            </article>
          );
        })}
      </div>
      <div className="reveal mt-4 grid gap-4 md:grid-cols-2">
        <div className="rounded-[24px] border border-line p-6">
          <h3 className="text-[15px] font-semibold">Free on every plan</h3>
          <ul className="mt-4 space-y-2.5 text-[14px]">
            {PLAN_INCLUDES.map((d) => (
              <li key={d} className="flex gap-2.5">
                <Check />
                {d}
              </li>
            ))}
          </ul>
        </div>
        <details className="faq group rounded-[24px] border border-line p-6">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold">
            What counts as a credit
            <Plus />
          </summary>
          <div className="pt-4">
            <CreditUnitsTable />
          </div>
        </details>
      </div>
    </section>
  );
}

/* ---------- faq ---------- */

function Plus() {
  return (
    <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-paper text-muted transition-transform duration-300 ease-[var(--ease-out)] group-open:rotate-45">
      <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M8 3v10M3 8h10" />
      </svg>
    </span>
  );
}

function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-6xl scroll-mt-24 px-5 pt-28 md:pt-36">
      <div className="grid gap-10 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="reveal">
          <h2 className="display text-[clamp(2rem,4.4vw,3.4rem)]">
            Questions,
            <span className="block text-muted">answered.</span>
          </h2>
          <p className="mt-5 max-w-sm text-[16px] leading-relaxed text-muted">Can&rsquo;t find yours? Sign in and ask from Settings, or read our <Link href="/privacy" className="text-ink underline decoration-line-strong underline-offset-4">privacy policy</Link>.</p>
        </div>
        <div className="reveal space-y-2.5">
          {FAQ.map((f) => (
            <details key={f.q} name="faq" className="faq group rounded-2xl border border-line bg-paper/60 px-5 transition-colors open:bg-sheet">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-4 text-[16px] font-semibold">
                {f.q}
                <Plus />
              </summary>
              <p className="max-w-[62ch] pb-5 text-[15px] leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------- closing + footer ---------- */

function Closing() {
  return (
    <section className="px-5 pt-28 md:pt-36">
      <div className="reveal relative mx-auto max-w-6xl overflow-hidden rounded-[32px] border border-line bg-paper/60 px-6 py-20 text-center md:py-24">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_50%_100%,color-mix(in_srgb,var(--color-brand)_14%,transparent),transparent)]" />
        <h2 className="display relative text-[clamp(2.2rem,5vw,3.8rem)]">
          Your next job is
          <span className="block text-brand">one call away.</span>
        </h2>
        <div className="relative mt-9 flex flex-wrap items-center justify-center gap-3">
          <ButtonLink href="/sign-up" className="h-12 rounded-full px-7 text-[15px]">
            Start free
          </ButtonLink>
          <ShareButton label="Send to a friend" tone="ghost" className="h-12 rounded-full px-6 text-[15px]" />
        </div>
        <p className="relative mt-4 text-[13px] text-muted">Free credits to start. No card needed.</p>
      </div>
    </section>
  );
}

function Footer() {
  const links: [string, string][] = [
    ["How it works", "#how"],
    ["Pricing", "#pricing"],
    ["FAQ", "#faq"],
    ["Privacy", "/privacy"],
    ["Terms", "/terms"],
    ["Log in", "/sign-in"],
  ];
  return (
    <footer className="mx-auto max-w-6xl px-5 pb-10 pt-20 text-[14px] text-muted">
      <div className="flex flex-col gap-8 border-t border-line pt-10 md:flex-row md:items-start md:justify-between">
        <div>
          <Wordmark className="text-[20px] text-ink" />
          <p className="mt-3 max-w-[36ch] leading-relaxed">Phone numbers and HR emails for freshers, students and career switchers in India.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3">
          {links.map(([l, h]) =>
            h.startsWith("/") ? (
              <Link key={h} href={h} className="transition-colors hover:text-ink">{l}</Link>
            ) : (
              <a key={h} href={h} className="transition-colors hover:text-ink">{l}</a>
            ),
          )}
        </nav>
      </div>
      <div className="mt-10 flex flex-col gap-2 text-[13px] md:flex-row md:justify-between">
        <p>&copy; Joblessly</p>
        <p>Reads only public company pages. Emails go out from your own Gmail.</p>
      </div>
    </footer>
  );
}
