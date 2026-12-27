import { Inter_Tight } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { CreditUnitsTable } from "@/components/credit-units";
import { HeroWindow } from "@/components/landing/hero-window";
import { ShareButton } from "@/components/share";
import { Wordmark, cx } from "@/components/ui";
import { PLAN_INCLUDES, PLANS, planPoints } from "@/lib/billing/plans";
import { SITE } from "@/lib/site";

const heroFont = Inter_Tight({ subsets: ["latin"], weight: ["600", "700", "800"], variable: "--font-hero" });
const at = (i: number) => ({ "--i": i }) as CSSProperties;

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
    <div className={cx("landing flex-1 overflow-x-clip", heroFont.variable)}>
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

/* ---------- shared ---------- */

const gradientBtn = "bg-[linear-gradient(180deg,#3d94ff,#0a6fe6)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.3)]";

function CtaButton({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className={cx(
        gradientBtn,
        "group inline-flex h-14 items-center gap-2 rounded-full px-8 text-[16px] font-semibold shadow-[inset_0_1px_0_rgb(255_255_255/0.35),0_14px_28px_-12px_rgb(10_114_232/0.65)] transition-transform duration-150 active:scale-[0.97]",
      )}
    >
      {children}
      <svg viewBox="0 0 16 16" className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 8h10M9 4l4 4-4 4" />
      </svg>
    </Link>
  );
}

function Heading({ lines, sub }: { lines: [string, string?]; sub?: string }) {
  return (
    <div className="reveal mx-auto max-w-3xl text-center">
      <h2 className="hero-type text-[clamp(2.2rem,5vw,3.9rem)]">
        {lines[0]}
        {lines[1] && <span className="block">{lines[1]}</span>}
      </h2>
      {sub && <p className="mx-auto mt-5 max-w-xl text-[17px] leading-relaxed text-muted">{sub}</p>}
    </div>
  );
}

/** A real product crop, light and dark. The parent sets the size and must be relative. */
function Shot({ name, alt, pos = "object-left-top" }: { name: string; alt: string; pos?: string }) {
  return (
    <>
      <Image src={`/shots/${name}-light.jpg`} alt={alt} fill sizes="(min-width: 768px) 640px, 100vw" className={cx("object-cover dark:hidden", pos)} />
      <Image src={`/shots/${name}-dark.jpg`} alt={alt} fill sizes="(min-width: 768px) 640px, 100vw" className={cx("hidden object-cover dark:block", pos)} />
    </>
  );
}

const SIZES = { search: [1460, 872], emails: [1446, 1846], calllog: [724, 1000], phones: [1446, 422], credits: [710, 808], boardcols: [2248, 860] } as const;

/** A crop shown at one shared scale of its real size, so every screenshot reads at the same zoom. */
function Crop({ name, alt, s = 0.7, className, pos }: { name: keyof typeof SIZES; alt: string; s?: number; className?: string; pos?: string }) {
  const [w, h] = SIZES[name];
  return (
    <div className={cx("absolute overflow-hidden rounded-[14px] border border-line bg-sheet shadow-[0_24px_48px_-24px_rgb(16_32_52/0.35)]", className)} style={{ width: (w / 2) * s, height: (h / 2) * s }}>
      <Shot name={name} alt={alt} pos={pos} />
    </div>
  );
}

const card = "rounded-[28px] border border-line bg-sheet shadow-[0_1px_2px_rgb(16_32_52/0.04),0_20px_40px_-32px_rgb(16_32_52/0.25)]";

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
      <header className="mx-auto flex h-[60px] max-w-[880px] items-center justify-between gap-3 rounded-full border border-line/70 bg-sheet/85 pl-6 pr-2 shadow-[0_10px_30px_-18px_rgb(16_32_52/0.25)] backdrop-blur-md">
        <Link href="/" aria-label="Joblessly home">
          <Wordmark className="text-[21px]" />
        </Link>
        <nav className="hidden items-center gap-1 text-[14.5px] md:flex" aria-label="Main">
          {links.map(([l, h]) => (
            <a key={h} href={h} className="rounded-full px-3.5 py-2 text-muted transition-colors hover:text-ink">
              {l}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <Link href="/sign-in" className="rounded-full px-4 py-2 text-[14.5px] text-muted transition-colors hover:text-ink">
            Log in
          </Link>
          <Link href="/sign-up" className={cx(gradientBtn, "flex h-11 items-center rounded-full px-5 text-[14.5px] font-semibold transition-transform duration-150 active:scale-[0.97]")}>
            Sign up
          </Link>
        </div>
      </header>
    </div>
  );
}

/* ---------- hero ---------- */

function Hero() {
  return (
    <section className="relative isolate px-5 pt-14 md:pt-20">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-24 -z-10 h-[820px] bg-[radial-gradient(70%_60%_at_50%_0%,color-mix(in_srgb,var(--color-brand)_18%,transparent),transparent_75%)]" />
      <div className="mx-auto max-w-4xl text-center">
        <p className="rise mx-auto inline-flex items-center gap-2 rounded-full border border-line bg-sheet px-4 py-2 text-[13.5px] text-muted shadow-[0_6px_18px_-14px_rgb(16_32_52/0.35)]" style={at(0)}>
          <span className="size-1.5 rounded-full bg-good" aria-hidden />
          Built for <span className="font-semibold text-ink">freshers and students</span> in India
        </p>
        <h1 className="hero-type rise mt-8 text-[clamp(2.9rem,7.6vw,5.6rem)]" style={at(1)}>
          Stop applying.
          <span className="mt-1 block text-muted">
            Start{" "}
            <span className="relative inline-block rounded-[0.16em] border-[0.055em] border-brand px-[0.14em] pb-[0.04em] text-ink">
              calling.
              <span aria-hidden className="absolute left-0 top-1/2 h-[0.32em] w-[0.08em] -translate-x-1/2 -translate-y-1/2 rounded-full border-[0.03em] border-brand bg-sheet" />
              <span aria-hidden className="absolute right-0 top-1/2 h-[0.32em] w-[0.08em] -translate-y-1/2 translate-x-1/2 rounded-full border-[0.03em] border-brand bg-sheet" />
            </span>
          </span>
        </h1>
        <p className="rise mx-auto mt-7 max-w-[52ch] text-[clamp(1.05rem,1.5vw,1.2rem)] leading-relaxed text-muted" style={at(2)}>
          Joblessly finds the phone numbers and HR emails a company publishes, drafts your first email from your resume, and reminds you to call back. All from your own Gmail.
        </p>
        <div className="rise mt-9 flex flex-col items-center gap-4" style={at(3)}>
          <CtaButton href="/sign-up">Get started free</CtaButton>
          <p className="text-center text-[13.5px] text-muted">
            <svg viewBox="0 0 16 16" className="-mt-0.5 mr-1.5 inline size-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
              <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
            </svg>
            Free credits to start. No card. Nothing sent without you.
          </p>
        </div>
      </div>
      <div className="rise mt-14 md:mt-16" style={at(4)}>
        <HeroWindow />
      </div>
    </section>
  );
}

/* ---------- how it works ---------- */

function Steps() {
  const steps = [
    { t: "Type a company.", d: "Any company you'd like to work at. Joblessly finds its official site and reads its contact, careers and about pages.", visual: <Crop name="search" alt="The company search box with recent searches" className="left-7 top-7" />, tint: "from-[#e4efff] to-[#f2f7ff] dark:from-[#10263d] dark:to-[#12161a]" },
    { t: "Get the contacts it publishes.", d: "Every phone and HR email, tagged Official or Guessed, with the page it came from. Best match for hiring first.", visual: <Crop name="emails" alt="Company emails tagged Official and Guessed with scores" className="left-7 top-7" />, tint: "from-[#e3f6ec] to-[#f3fbf7] dark:from-[#12352a] dark:to-[#12161a]" },
    { t: "Call, or send a clean email.", d: "Dial straight from the page or send an AI draft from your Gmail. No answer? Log it and pick when to call back.", visual: (
        <>
          <Crop name="calllog" alt="The call log with a They didn't pick up option" className="right-7 top-7" />
          <Crop name="phones" alt="A phone number tagged Official with a Call button" className="bottom-6 left-6 z-10" />
        </>
      ), tint: "from-[#fff0e4] to-[#fff8f2] dark:from-[#3a2a1d] dark:to-[#12161a]" },
  ];
  return (
    <section id="how" className="mx-auto max-w-[1280px] scroll-mt-28 px-5 pt-24 md:pt-32">
      <Heading lines={["From a company name,", "to a real conversation."]} />
      <ol className="mt-16 grid gap-10 md:grid-cols-3 md:gap-6">
        {steps.map((s, i) => (
          <li key={s.t} className="reveal">
            <div className={cx("relative h-[280px] overflow-hidden rounded-[24px] border border-line bg-gradient-to-br", s.tint)}>
              {s.visual}
            </div>
            <div className="mt-6 flex items-center gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full border border-line-strong text-[13px] font-medium text-muted">{i + 1}</span>
              <h3 className="text-[19px] font-semibold tracking-tight">{s.t}</h3>
            </div>
            <p className="mt-3 pl-10 pr-4 text-[15.5px] leading-relaxed text-muted">{s.d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ---------- features ---------- */

function FeatureCard({ t, d, className, children, visual = "h-[300px]" }: { t: string; d: string; className?: string; children: ReactNode; visual?: string }) {
  return (
    <div className={cx(card, "reveal flex flex-col overflow-hidden", className)}>
      <div className={cx("relative overflow-hidden border-b border-line", visual)}>{children}</div>
      <div className="px-7 pb-7 pt-6">
        <h3 className="text-[19px] font-semibold tracking-tight">{t}</h3>
        <p className="mt-2 max-w-[46ch] text-[15.5px] leading-relaxed text-muted">{d}</p>
      </div>
    </div>
  );
}

function Features() {
  return (
    <section id="features" className="mx-auto max-w-[1180px] scroll-mt-28 px-5 pt-28 md:pt-36">
      <Heading lines={["More than a contact list.", "A job search that keeps track."]} sub="Portals put you in a queue behind an ATS. Joblessly gets you to a person, then remembers every company for you." />
      <div className="mt-16 grid gap-6 md:grid-cols-6">
        <FeatureCard className="md:col-span-3" visual="h-[300px] bg-paper/50" t="Every contact, with its source." d="See where each email and number came from, and whether it's Official or a guess. Hiring addresses score highest.">
          <Crop name="emails" alt="Emails tagged Official and Guessed, sorted by score" s={0.75} className="left-7 top-7" />
        </FeatureCard>
        <FeatureCard className="md:col-span-3" visual="h-[300px] bg-paper/50" t="A board that keeps your place." d="To call, Called, Awaiting, Selected. Drag a company along, or let replies move it for you.">
          <Crop name="boardcols" alt="The board with company cards in To call, Called, Awaiting and Selected" s={0.72} className="left-7 top-7" />
        </FeatureCard>
        <FeatureCard className="md:col-span-2" t="Sent from your Gmail." d="Emails go from your own address, so replies land in your inbox." visual="h-[230px] bg-paper/50">
          <div aria-hidden className="absolute inset-0 grid place-items-center">
            <div className="w-[80%] rounded-2xl border border-line bg-sheet p-4 text-[13px] shadow-[0_16px_32px_-24px_rgb(16_32_52/0.4)]">
              <p className="text-muted">To careers@company.in</p>
              <p className="mt-1 font-semibold">Backend fresher who ships APIs</p>
              <div className="mt-2.5 space-y-1.5">
                <div className="h-2 w-full rounded-full bg-line" />
                <div className="h-2 w-4/5 rounded-full bg-line" />
              </div>
              <span className="mt-4 inline-flex h-9 items-center gap-2 rounded-full bg-brand px-4 font-semibold text-on-brand">
                Send from Gmail
                <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor"><path d="M2 21 23 12 2 3v7l15 2-15 2z" /></svg>
              </span>
            </div>
          </div>
        </FeatureCard>
        <FeatureCard className="md:col-span-2" t="Call-back reminders." d="Nobody picked up? Pick a time and get reminded with the number ready." visual="h-[230px] bg-paper/50">
          <div aria-hidden className="absolute inset-0 grid place-items-center">
            <div className="w-[80%] space-y-3">
              <div className="flex flex-wrap justify-center gap-2 text-[13px] font-semibold">
                <span className="rounded-full bg-brand px-3.5 py-2 text-on-brand">In 15 min</span>
                <span className="rounded-full border border-line-strong bg-sheet px-3.5 py-2">In 1 hour</span>
                <span className="rounded-full border border-line-strong bg-sheet px-3.5 py-2">Tomorrow</span>
              </div>
              <div className="rounded-2xl border border-line bg-sheet p-3.5 text-[13px] shadow-[0_16px_32px_-24px_rgb(16_32_52/0.4)]">
                <p className="flex items-center gap-2 font-semibold">
                  <span className="ping size-2 rounded-full bg-brand text-brand" />
                  Call-back due at 2:20 pm
                </p>
                <p className="mt-0.5 pl-4 text-muted">Number from their contact page</p>
              </div>
            </div>
          </div>
        </FeatureCard>
        <FeatureCard className="md:col-span-2" t="Credits you can see." d="Searches, drafts and scans, counted plainly. Sending and calling are always free." visual="h-[230px] bg-paper/50">
          <Crop name="credits" alt="The credits panel showing searches, drafts and scans left" s={0.85} className="left-7 top-7" />
        </FeatureCard>
        <div className={cx(card, "reveal grid items-center gap-6 p-7 md:col-span-6 md:grid-cols-[minmax(0,1fr)_auto] md:p-9")}>
          <div>
            <h3 className="text-[19px] font-semibold tracking-tight">Autopilot for job alerts.</h3>
            <p className="mt-2 max-w-[56ch] text-[15.5px] leading-relaxed text-muted">Forward the job alerts you already get. Joblessly finds the contacts for every company in them, so your list fills itself.</p>
          </div>
          <div aria-hidden className="flex flex-wrap gap-2 text-[13.5px] font-semibold">
            {["LinkedIn", "Naukri", "Indeed", "foundit", "Internshala"].map((p) => (
              <span key={p} className="rounded-full border border-line bg-paper/60 px-4 py-2">{p}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ---------- privacy ---------- */

function Privacy() {
  const cols: [string, string, ReactNode][] = [
    ["Public pages only", "Contacts come only from what a company publishes. We follow robots.txt and show the page each one came from.", <path key="a" d="M4 12h16M12 4c2.5 2.7 2.5 13.3 0 16M12 4c-2.5 2.7-2.5 13.3 0 16M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16" />],
    ["You press send", "Every email is a draft until you send it, from your own Gmail. Nothing ever goes out on its own.", <path key="b" d="M3 20 21 12 3 4v6l12 2-12 2z" />],
    ["Your Gmail stays yours", "We keep only sender, subject and a one-line preview of mail we sort. Disconnect, and it's deleted.", <path key="c" d="M6.5 11V8a5.5 5.5 0 0 1 11 0v3M5.5 11h13v9.5h-13z" />],
  ];
  return (
    <section id="privacy" className="mx-auto max-w-[1100px] scroll-mt-28 px-5 pt-28 md:pt-36">
      <Heading lines={["Private by default."]} sub="Nothing is sent without you, and your mail never leaves Gmail." />
      <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line">
        {cols.map(([t, d, icon]) => (
          <div key={t} className="reveal px-8 text-center">
            <svg viewBox="0 0 24 24" className="mx-auto size-7 text-brand" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {icon}
            </svg>
            <h3 className="mt-5 text-[18px] font-semibold tracking-tight">{t}</h3>
            <p className="mx-auto mt-2.5 max-w-[30ch] text-[15px] leading-relaxed text-muted">{d}</p>
          </div>
        ))}
      </div>
      <p className="reveal mt-12 text-center text-[14.5px]">
        <Link href="/privacy" className="font-semibold text-brand underline-offset-4 hover:underline">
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
    <section id="pricing" className="mx-auto max-w-[1180px] scroll-mt-28 px-5 pt-28 md:pt-36">
      <Heading lines={["Start free.", "Pay only when it works."]} sub="Paid passes last 30 days and never auto-renew." />
      <div className={cx(card, "reveal mt-14 overflow-hidden")}>
        <div className="grid gap-px bg-line md:grid-cols-2 xl:grid-cols-4">
          {items.map(({ plan, cta }) => {
            const featured = plan.id === "pro";
            return (
              <article key={plan.id} className={cx("flex flex-col p-7", featured ? "bg-[color-mix(in_srgb,var(--color-brand-tint)_55%,var(--color-sheet))]" : "bg-sheet")}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[15px] font-semibold">{plan.name}</h3>
                  {featured && <span className="rounded-full bg-brand px-2.5 py-0.5 text-[12px] font-semibold text-on-brand">Popular</span>}
                </div>
                <p className="mt-5 flex items-baseline gap-1.5">
                  <span className="hero-type tabular text-[46px]">{plan.priceLabel}</span>
                  <span className="text-[14px] text-muted">{plan.id === "free" ? "one time" : "/ 30 days"}</span>
                </p>
                <ul className="mt-6 flex-1 space-y-3 text-[14.5px] leading-snug">
                  {planPoints(plan).map((d) => (
                    <li key={d} className="flex gap-2.5">
                      <svg viewBox="0 0 20 20" className="mt-0.5 size-4 shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                        <path d="m5 10.5 3.2 3L15 7" />
                      </svg>
                      {d}
                    </li>
                  ))}
                </ul>
                <Link
                  href={plan.id === "free" ? "/sign-up" : `/sign-up?plan=${plan.id}`}
                  className={cx(
                    "mt-8 flex h-12 items-center justify-center rounded-full text-[15px] font-semibold transition-[transform,border-color] duration-150 active:scale-[0.97]",
                    featured ? gradientBtn : "border border-line-strong bg-sheet hover:border-ink/40",
                  )}
                >
                  {cta}
                </Link>
              </article>
            );
          })}
        </div>
        <div className="flex flex-col gap-3 border-t border-line px-7 py-5 text-[14px] md:flex-row md:items-center">
          <p className="shrink-0 font-semibold">Free on every plan</p>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-muted">
            {PLAN_INCLUDES.map((d) => (
              <li key={d} className="flex items-center gap-1.5">
                <span aria-hidden className="text-brand">✓</span>
                {d}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className={cx(card, "reveal mt-6 p-7")}>
        <h3 className="text-[17px] font-semibold tracking-tight">What counts as a credit</h3>
        <p className="mt-1 text-[14px] text-muted">Only these use credits. Everything else is free.</p>
        <div className="mt-5">
          <CreditUnitsTable />
        </div>
      </div>
    </section>
  );
}

/* ---------- faq ---------- */

function Faq() {
  return (
    <section id="faq" className="mx-auto max-w-[820px] scroll-mt-28 px-5 pt-28 md:pt-36">
      <Heading lines={["Frequently asked questions"]} />
      <div className={cx(card, "reveal mt-12 divide-y divide-line overflow-hidden")}>
        {FAQ.map((f) => (
          <details key={f.q} name="faq" className="faq group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 px-6 py-5 text-[16px] font-semibold transition-colors hover:bg-paper/50 md:px-7">
              {f.q}
              <svg viewBox="0 0 16 16" className="size-4 shrink-0 text-muted transition-transform duration-300 ease-[var(--ease-out)] group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="m4 6 4 4 4-4" />
              </svg>
            </summary>
            <p className="max-w-[64ch] px-6 pb-6 text-[15.5px] leading-relaxed text-muted md:px-7">{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/* ---------- closing + footer ---------- */

function Closing() {
  return (
    <section className="relative isolate mt-28 overflow-hidden px-5 pb-10 pt-36 text-center md:mt-36 md:pt-44">
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 [mask-image:linear-gradient(to_bottom,transparent,#000_30%,#000_70%,transparent)]">
        <div className="absolute left-1/2 top-16 h-[1400px] w-[2600px] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-brand)_7%,transparent)_70%,color-mix(in_srgb,var(--color-brand)_30%,transparent)_93%,transparent)] blur-2xl" />
      </div>
      <h2 className="hero-type reveal mx-auto max-w-3xl text-[clamp(2.6rem,6.5vw,4.8rem)]">
        Your next job is
        <span className="block">one call away.</span>
      </h2>
      <div className="reveal mt-10 flex flex-col items-center gap-3">
        <CtaButton href="/sign-up">Start finding contacts</CtaButton>
        <ShareButton label="or send it to a friend" tone="ghost" className="h-auto px-2 py-1 text-[14px] font-medium text-muted" />
      </div>
    </section>
  );
}

function Footer() {
  const links: [string, string][] = [
    ["Pricing", "#pricing"],
    ["FAQ", "#faq"],
    ["Privacy", "/privacy"],
    ["Terms", "/terms"],
    ["Log in", "/sign-in"],
  ];
  return (
    <footer className="mx-auto flex max-w-[1180px] flex-col gap-5 px-5 pb-10 pt-24 text-[14.5px] text-muted md:flex-row md:items-center md:justify-between">
      <div className="flex items-center gap-3">
        <Wordmark className="text-[20px] text-ink" />
        <span className="text-[13.5px]">&copy; Joblessly</span>
      </div>
      <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
        {links.map(([l, h]) =>
          h.startsWith("/") ? (
            <Link key={h} href={h} className="transition-colors hover:text-ink">{l}</Link>
          ) : (
            <a key={h} href={h} className="transition-colors hover:text-ink">{l}</a>
          ),
        )}
      </nav>
    </footer>
  );
}
