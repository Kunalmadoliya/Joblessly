import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { ShareButton } from "@/components/share";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge, ButtonLink, Wordmark, cx } from "@/components/ui";
import { PLANS } from "@/lib/billing/plans";
import { SITE } from "@/lib/site";

const at = (i: number) => ({ "--i": i }) as CSSProperties;
const after = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

const FAQ = [
  {
    q: "Where do the phone numbers and emails come from?",
    a: "Only from pages the company publishes itself: contact, careers, about. Joblessly follows each site's robots.txt and shows you the page every number came from.",
  },
  {
    q: "What if a company doesn't list an HR email?",
    a: "Joblessly tries hr@, careers@, jobs@ and info@ on the company's domain and keeps them only if that domain actually receives mail. Guesses are always marked as guesses.",
  },
  {
    q: "Does it send emails without asking me?",
    a: "Never. AI writes a draft from your resume. You edit it and press send. It goes out from your own Gmail, so replies land in your inbox.",
  },
  {
    q: "What happens when someone doesn't pick up?",
    a: "Tap “Didn't pick up”, choose when to try again (15 minutes, an hour, tomorrow morning) and Joblessly pops up a reminder with the number ready to dial.",
  },
  {
    q: "Will it delete my emails?",
    a: "No. If you turn on inbox sorting, newsletters and promotions are archived under a label you can open any time. Replies from companies are labelled and move your board.",
  },
  {
    q: "Was this really built by AI?",
    a: "Yes, the code and the words. Which is the point: AI is great at the boring parts of a job search. It still can't pick up a phone and sound like you.",
  },
];

export default function Home() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE.name,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    description: SITE.description,
    url: SITE.url,
    offers: Object.values(PLANS).map((p) => ({ "@type": "Offer", name: p.name, price: p.pricePaise / 100, priceCurrency: "INR" })),
  };
  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };

  return (
    <div className="flex-1 overflow-x-clip">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([jsonLd, faqLd]) }} />
      <Nav />
      <main>
        <Hero />
        <Bento />
        <Ticker />
        <Flow />
        <Who />
        <Pricing />
        <Faq />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}

function Nav() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-sheet/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-5">
        <Link href="/" aria-label="Joblessly home">
          <Wordmark className="text-[24px]" />
        </Link>
        <nav className="flex items-center gap-1 text-[14px]" aria-label="Main">
          <a href="#how" className="hidden rounded-full px-3.5 py-2 font-semibold text-muted hover:text-ink md:block">How it works</a>
          <a href="#who" className="hidden rounded-full px-3.5 py-2 font-semibold text-muted hover:text-ink md:block">Who it&rsquo;s for</a>
          <a href="#pricing" className="hidden rounded-full px-3.5 py-2 font-semibold text-muted hover:text-ink md:block">Pricing</a>
          <ThemeToggle className="mx-1" />
          <Link href="/sign-in" className="hidden rounded-full px-3 py-2 font-semibold text-ink sm:block">Sign in</Link>
          <ButtonLink href="/sign-up">Start free</ButtonLink>
        </nav>
      </div>
    </header>
  );
}

function Hero() {
  const words = ["first job?", "internship?", "placement?", "interview?"];
  return (
    <section className="mx-auto max-w-7xl px-5 pb-16 pt-14 text-center md:pb-24 md:pt-24">
      <p className="rise inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-[13px] font-semibold" style={at(0)}>
        <span className="ping size-2 rounded-full bg-ink text-ink" aria-hidden />
        For freshers. Yes, an AI built this.
      </p>
      <h1 className="display mt-7 text-[clamp(3.3rem,10.5vw,9.6rem)]">
        <span className="sr-only">AI took your first job? Stop applying. Start calling.</span>
        <span aria-hidden className="rise block" style={at(1)}>AI took your</span>
        <span aria-hidden className="rise block" style={at(2)}>
          <span className="rotator center">
            <span>
              {[...words, words[0]].map((w, i) => (
                <span key={i}>{w}</span>
              ))}
            </span>
          </span>
        </span>
      </h1>
      <div className="mx-auto mt-10 flex max-w-2xl flex-col items-center gap-9">
        <p className="rise max-w-[40ch] text-[clamp(1.15rem,2vw,1.5rem)] leading-snug" style={at(3)}>
          Portals and AI filters reject freshers before a person reads a line. <span className="text-muted">Joblessly gets you to the person: their number, their email, your first message, and a nudge to call back.</span>
        </p>
        <div className="rise flex w-full max-w-xl flex-col items-center gap-3" style={at(4)}>
          <form action="/sign-up" className="flex w-full items-center gap-2 rounded-full border border-ink bg-sheet p-1.5 pl-5">
            <label htmlFor="hero-q" className="sr-only">Company name or website</label>
            <input id="hero-q" name="q" placeholder="Try a company you like" className="h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
            <button className="h-11 shrink-0 rounded-full bg-ink px-5 text-[14px] font-semibold text-sheet transition-[background-color,transform] duration-150 hover:bg-ink-soft active:scale-[0.97]">
              Find contacts
            </button>
          </form>
          <p className="text-[13px] text-muted">Free, 10 emails a day. No card.</p>
        </div>
      </div>
    </section>
  );
}

function Tile({ className, children, label, i = 0 }: { className?: string; children: ReactNode; label: string; i?: number }) {
  return (
    <article aria-label={label} style={at(i)} className={cx("rise relative flex flex-col overflow-hidden rounded-card p-6 md:p-7", className)}>
      {children}
    </article>
  );
}

function TileHead({ title, note, dim }: { title: string; note: string; dim?: boolean }) {
  return (
    <header className="mb-5">
      <h3 className="display text-[clamp(1.6rem,2.4vw,2.1rem)]">{title}</h3>
      <p className={cx("mt-2 max-w-[42ch] text-[14.5px] leading-relaxed", dim ? "text-veil" : "text-muted")}>{note}</p>
    </header>
  );
}

function Bento() {
  const rows = [
    { k: "Phone", v: "+91 80 4718 2290", src: "/contact", score: 92 },
    { k: "Email", v: "careers@kestrel-logistics.in", src: "/careers", score: 95 },
    { k: "Email", v: "priya.n@kestrel-logistics.in", src: "/team", score: 71 },
    { k: "Guess", v: "hr@kestrel-logistics.in", src: "mail server found", score: 45 },
  ];
  const inbox = [
    { from: "Kestrel Logistics", s: "Interview on Thursday?", tag: "Interview", v: "solid" as const },
    { from: "Monsoon Retail", s: "Your assessment link", tag: "Assessment", v: "outline" as const },
    { from: "Daily Job Digest", s: "50 new jobs for you", tag: "Archived", v: "strike" as const, strike: true },
    { from: "Course Sale", s: "Last day: 90% off", tag: "Archived", v: "strike" as const, strike: true },
  ];
  return (
    <section id="how" className="mx-auto max-w-7xl scroll-mt-20 px-5 pb-24">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-6">
        <Tile label="Contacts from one search" i={5} className="border border-line bg-sheet md:col-span-4 md:row-span-2">
          <TileHead title="One search. Every number." note="Type a company. Joblessly reads its own pages and lists each phone and email with where it was found." />
          <div className="flex h-12 items-center rounded-full border border-line px-5 text-[15px]">
            <span className="caret">Kestrel Logistics</span>
          </div>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="display text-[clamp(1.9rem,3.6vw,2.8rem)]">Kestrel Logistics</p>
              <p className="mt-1 text-[14px] text-muted">kestrel-logistics.in. 9 pages read in 14 seconds.</p>
            </div>
            <Badge variant="soft">Hiring backend, ops</Badge>
          </div>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {rows.map((r, i) => (
              <li key={r.v} style={at(i + 8)} className="rise-sm grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3 py-3.5 text-[14.5px]">
                <span className="text-muted">{r.k}</span>
                <span className="min-w-0">
                  <span className="tabular block truncate font-semibold">{r.v}</span>
                  <span className="block truncate text-[12.5px] text-muted">{r.src}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-paper sm:block">
                    <span className="block h-full rounded-full bg-ink" style={{ width: `${r.score}%` }} />
                  </span>
                  <span className="tabular w-6 text-right text-[13px] font-semibold">{r.score}</span>
                </span>
              </li>
            ))}
          </ul>
        </Tile>

        <Tile label="Call-back reminder" i={6} className="bg-paper md:col-span-2">
          <TileHead dim title="No answer isn’t a no." note="Tap “Didn’t pick up”, pick a time, and the number pops up when it’s due." />
          <div className="mt-auto rounded-[18px] border border-line bg-sheet p-4 shadow-[0_18px_40px_-20px_rgb(0_0_0/0.25)]">
            <p className="flex items-center gap-2 text-[12.5px] font-semibold text-veil">
              <span className="ping size-2 rounded-full bg-ink text-ink" aria-hidden />
              Due now. Attempt 2.
            </p>
            <p className="mt-1.5 text-[16px] font-semibold">Call Kestrel Logistics</p>
            <p className="tabular text-[13.5px] text-veil">+91 80 4718 2290</p>
            <div className="mt-3 flex gap-2">
              <span className="flex h-9 items-center rounded-full bg-ink px-4 text-[13px] font-semibold text-sheet">Call now</span>
              <span className="flex h-9 items-center rounded-full border border-line-strong px-4 text-[13px] font-semibold">In 30 min</span>
            </div>
          </div>
        </Tile>

        <Tile label="AI email draft" i={7} className="bg-paper md:col-span-2">
          <TileHead title="Your first email, drafted." note="From your resume and the company’s brief. You edit, you send." />
          <div className="mt-auto space-y-1.5 rounded-[18px] border border-line bg-sheet p-4 text-[13.5px] leading-relaxed">
            <p className="font-semibold">Backend fresher who ships freight APIs</p>
            <p className="type-in text-muted" style={after(900)}>Hi Priya, I saw Kestrel is moving</p>
            <p className="type-in text-muted" style={after(2500)}>shippers off spreadsheets. My final-</p>
            <p className="type-in caret text-muted" style={after(4100)}>year project tracks 40k events a day.</p>
          </div>
        </Tile>

        <Tile label="Inbox sorting" i={8} className="border border-line bg-sheet md:col-span-3">
          <TileHead title="Replies up top. Noise archived." note="Interview, assessment, rejection: labelled and moved on your board. Nothing gets deleted." />
          <ul className="mt-auto divide-y divide-line">
            {inbox.map((m, i) => (
              <li key={m.from} className="flex items-center justify-between gap-3 py-3">
                <span className={cx("min-w-0", m.strike && "text-muted")}>
                  <span className="block truncate text-[14px] font-semibold">{m.from}</span>
                  <span className={cx("block w-fit max-w-full truncate text-[13px] text-muted", m.strike && "strike")} style={after(1200 + i * 250)}>{m.s}</span>
                </span>
                <Badge variant={m.v}>{m.tag}</Badge>
              </li>
            ))}
          </ul>
        </Tile>

        <Tile label="Built by AI" i={9} className="border-2 border-ink bg-sheet md:col-span-3">
          <p className="text-[13px] font-semibold text-veil">Full disclosure</p>
          <p className="display mt-4 text-[clamp(2.2rem,4.4vw,3.8rem)]">An AI built this site.</p>
          <dl className="mt-8 grid grid-cols-2 gap-3">
            <div className="rounded-[18px] bg-paper p-4">
              <dt className="text-[13px] text-veil">Code written by AI</dt>
              <dd className="display tabular mt-2 text-[44px]">100%</dd>
            </div>
            <div className="rounded-[18px] border border-line p-4">
              <dt className="text-[13px] text-veil">Calls made by AI</dt>
              <dd className="display tabular mt-2 text-[44px]">0</dd>
            </div>
          </dl>
          <p className="mt-auto pt-8 text-[17px] leading-snug text-veil-soft">
            It found the numbers, wrote the drafts and sorted the inbox. It still can&rsquo;t make the call.
            <span className="font-semibold text-ink"> That part&rsquo;s yours.</span>
          </p>
        </Tile>
      </div>
    </section>
  );
}

function Ticker() {
  const no = ["Auto-rejected", "2 years experience required", "Referral only", "Position filled", "Seen, no reply", "ATS score: 41", "We’ll keep your CV on file", "Ghosted"];
  return (
    <section aria-label="What portals tell freshers" className="border-y border-line py-14">
      <div className="mx-auto max-w-7xl px-5">
        <h2 className="display reveal mx-auto max-w-4xl text-center text-[clamp(2.4rem,5.6vw,4.8rem)]">The portal said no before a person saw you.</h2>
      </div>
      <div className="mt-10 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_8%,#000_92%,transparent)]" aria-hidden>
        <div className="marquee gap-3">
          {[...no, ...no].map((t, i) => (
            <span key={i} className="flex h-14 shrink-0 items-center rounded-full border border-line px-6 text-[18px] font-semibold text-muted line-through decoration-ink decoration-2">
              {t}
            </span>
          ))}
        </div>
      </div>
      <p className="reveal mx-auto mt-10 max-w-7xl px-5 text-center text-[clamp(1.2rem,2vw,1.6rem)] font-semibold">A phone call skips all of it.</p>
    </section>
  );
}

function Flow() {
  const steps = [
    { t: "Search once.", d: "Type a company name or website. Joblessly finds the official site and checks it loads.", span: "md:col-span-2" },
    { t: "Get every number.", d: "Up to 12 pages read, contact and careers first. Every phone and email, with the page it came from.", span: "md:col-span-4", hi: true },
    { t: "No HR email? We try the usual ones.", d: "hr@, careers@, jobs@, info@. Kept only if the company’s mail server exists.", span: "md:col-span-3" },
    { t: "Your first email, written.", d: "A 4-line brief on the company, then 120 words from your resume. Never invents experience.", span: "md:col-span-3" },
    { t: "Sent from your Gmail.", d: "Replies land in your own inbox. The company moves to Awaiting and gets a follow-up date.", span: "md:col-span-3" },
    { t: "Call, and call back.", d: "Log every call. Missed ones come back as reminders with the number ready to dial.", span: "md:col-span-3", hi: true },
  ];
  return (
    <section className="py-24">
      <div className="mx-auto max-w-7xl px-5">
        <h2 className="display reveal mx-auto max-w-4xl text-center text-[clamp(2.6rem,6vw,5.2rem)]">Stop applying. Start calling.</h2>
        <p className="reveal mx-auto mt-5 max-w-xl text-center text-[17px] text-muted">Six steps, most of them done for you.</p>
        <ol className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-6">
          {steps.map((s, i) => (
            <li key={s.t} className={cx("reveal flex min-h-[220px] flex-col justify-between rounded-card p-7", s.span, s.hi ? "bg-paper" : "border border-line")}>
              <span className={cx("tabular text-[14px] font-semibold", s.hi ? "text-muted" : "text-veil")}>Step {i + 1}</span>
              <div>
                <h3 className="display text-[clamp(1.7rem,2.6vw,2.4rem)]">{s.t}</h3>
                <p className={cx("mt-3 max-w-[52ch] text-[15px] leading-relaxed", s.hi ? "text-muted" : "text-veil")}>{s.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Who() {
  const others = [
    { who: "Students.", line: "Internship season without 200 open tabs. Search, call, track." },
    { who: "Freelancers.", line: "Find the businesses you want as clients and call the person who decides." },
    { who: "Switchers.", line: "New industry, no network in it yet. Here are the numbers to start one." },
  ];
  return (
    <section id="who" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-24">
      <h2 className="display reveal mx-auto max-w-4xl text-center text-[clamp(2.6rem,6vw,5.2rem)]">Made for people without a referral.</h2>
      <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-3 md:grid-rows-[auto_auto]">
        <article className="reveal flex min-h-[420px] flex-col justify-between rounded-card border-2 border-ink bg-sheet p-8 md:col-span-2 md:row-span-2 md:p-12">
          <p className="text-[14px] font-semibold text-veil">Mostly, freshers</p>
          <div>
            <p className="display text-[clamp(3.4rem,9vw,8rem)]">Freshers.</p>
            <p className="mt-6 max-w-[40ch] text-[clamp(1.05rem,1.6vw,1.3rem)] leading-relaxed text-veil-soft">
              No experience to show an ATS, no senior to refer you, and every portal wants two years. Skip the queue and talk to the people who hire.
            </p>
          </div>
        </article>
        {others.slice(0, 2).map((p) => (
          <article key={p.who} className="reveal flex min-h-[200px] flex-col justify-between rounded-card bg-paper p-7">
            <p className="display text-[clamp(2rem,3.4vw,2.8rem)]">{p.who}</p>
            <p className="mt-6 max-w-sm text-[15.5px] leading-relaxed text-muted">{p.line}</p>
          </article>
        ))}
        <article className="reveal flex flex-col justify-between gap-4 rounded-card border border-line p-7 md:col-span-3 md:flex-row md:items-center">
          <p className="display text-[clamp(2rem,3.4vw,2.8rem)]">{others[2].who}</p>
          <p className="max-w-sm text-[15.5px] leading-relaxed text-muted">{others[2].line}</p>
        </article>
      </div>
    </section>
  );
}

function Pricing() {
  const items = [
    { plan: PLANS.free, detail: ["Unlimited searches", "AI briefs and drafts", "Call-back reminders", "Inbox sorting"], cta: "Start free" },
    { plan: PLANS.pro, detail: ["Everything in Free", "A 30-day pass", "Pay by UPI or card"], cta: "Get Pro" },
    { plan: PLANS.lifetime, detail: ["Everything, for good", "Pay once, never renew", "Up to 300 a day keeps your Gmail safe"], cta: "Get Lifetime" },
  ];
  return (
    <section id="pricing" className="border-t border-line py-24">
      <div className="mx-auto max-w-7xl scroll-mt-16 px-5">
        <h2 className="display reveal text-center text-[clamp(2.6rem,6vw,5.2rem)]">Start free. Pay when it works.</h2>
        <p className="reveal mx-auto mt-5 max-w-xl text-center text-[17px] text-muted">Plans count emails you send. Searching, calling, reminders and inbox sorting are always free.</p>
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-3">
          {items.map(({ plan, detail, cta }) => {
            const dark = plan.id === "lifetime";
            return (
              <article key={plan.id} className={cx("reveal flex flex-col rounded-card p-8", dark ? "border-2 border-ink" : plan.id === "pro" ? "bg-paper" : "border border-line")}>
                <h3 className="text-[18px] font-semibold">{plan.name}</h3>
                <p className="display tabular mt-6 text-[60px]">{plan.priceLabel.replace(" once", "")}</p>
                <p className={cx("mt-2 text-[15px] font-semibold", dark ? "text-veil" : "text-muted")}>
                  {plan.id === "lifetime" ? "One payment. " : ""}
                  {plan.blurb}
                </p>
                <ul className="mt-8 flex-1 space-y-3 text-[15px]">
                  {detail.map((d) => (
                    <li key={d} className="flex gap-3">
                      <span aria-hidden>✓</span>
                      {d}
                    </li>
                  ))}
                </ul>
                <ButtonLink href={plan.id === "free" ? "/sign-up" : `/sign-up?plan=${plan.id}`} tone={dark ? "inverse" : plan.id === "free" ? "outline" : "solid"} size="lg" className="mt-8 w-full">
                  {cta}
                </ButtonLink>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="border-t border-line py-24">
      <div className="mx-auto max-w-3xl px-5">
        <h2 className="display reveal mb-10 text-center text-[clamp(2.6rem,6vw,5.2rem)]">Questions.</h2>
        <div className="divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[18px] font-semibold">
                {f.q}
                <span aria-hidden className="text-[24px] leading-none transition-transform duration-200 group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 max-w-[62ch] text-[16px] leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="px-3 pb-3">
      <div className="reveal mx-auto max-w-[1400px] rounded-[32px] bg-paper px-6 py-24 text-center md:py-32">
        <h2 className="display mx-auto max-w-5xl text-[clamp(3rem,8vw,7rem)]">AI can&rsquo;t take a phone call. You can.</h2>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <ButtonLink href="/sign-up" tone="inverse" size="lg">Start free</ButtonLink>
          <ShareButton label="Send to a friend" tone="ghost" className="h-14 border border-ink px-8 text-[16px]" />
        </div>
        <p className="mt-5 text-[14px] text-muted">10 emails a day free. No card needed.</p>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="mx-auto grid w-full max-w-7xl gap-8 px-5 py-14 text-[14px] text-muted md:grid-cols-[1.2fr_1fr_1fr]">
      <div>
        <Wordmark className="text-[28px] text-ink" />
        <p className="mt-2 max-w-xs">For freshers, students, freelancers and career switchers in India. Built by AI, used by humans.</p>
      </div>
      <p>Joblessly only reads pages a company publishes, follows each site&rsquo;s robots.txt and waits between requests.</p>
      <p>Emails go out from your own Gmail. Your inbox is read only after you allow it, and only to sort replies.</p>
    </footer>
  );
}
