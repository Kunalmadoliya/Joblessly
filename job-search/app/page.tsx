import Link from "next/link";
import { ShareButton } from "@/components/share";
import { Badge, ButtonLink, Card, Wordmark, cx } from "@/components/ui";
import { PLANS } from "@/lib/billing/plans";
import { SITE } from "@/lib/site";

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
    q: "I'm a freelancer, not a job seeker. Does it work for me?",
    a: "Yes. Search the businesses you want as clients, call the people who decide, and track who said yes, who's thinking and who passed.",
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
    <div className="flex-1">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify([jsonLd, faqLd]) }} />
      <Nav />
      <main>
        <Hero />
        <Who />
        <Flow />
        <Callbacks />
        <Numbers />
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
    <header className="sticky top-0 z-30 border-b border-line bg-sheet/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
        <Link href="/" aria-label="Joblessly home">
          <Wordmark className="text-[24px]" />
        </Link>
        <nav className="flex items-center gap-1 text-[14px]" aria-label="Main">
          <a href="#how" className="hidden rounded-full px-3.5 py-2 font-semibold text-muted hover:text-ink md:block">How it works</a>
          <a href="#who" className="hidden rounded-full px-3.5 py-2 font-semibold text-muted hover:text-ink md:block">Who it&rsquo;s for</a>
          <a href="#pricing" className="hidden rounded-full px-3.5 py-2 font-semibold text-muted hover:text-ink md:block">Pricing</a>
          <Link href="/sign-in" className="rounded-full px-3.5 py-2 font-semibold text-ink">Sign in</Link>
          <ButtonLink href="/sign-up" className="ml-1">Start free</ButtonLink>
        </nav>
      </div>
    </header>
  );
}

function Hero() {
  return (
    <section className="mx-auto max-w-7xl px-5 pb-16 pt-14 md:pt-24">
      <Badge variant="soft" className="h-8 px-3.5 text-[13px]">For freshers, students, freelancers and career switchers</Badge>
      <h1 className="display mt-6 text-[clamp(3.4rem,11vw,9.5rem)]">
        Stop applying.
        <br />
        Start calling.
      </h1>
      <div className="mt-8 grid gap-8 md:grid-cols-[minmax(0,560px)_1fr] md:items-end">
        <p className="text-[clamp(1.05rem,1.6vw,1.3rem)] leading-relaxed text-muted">
          Joblessly finds the phone numbers and emails a company publishes, writes your first email, and reminds you to call
          back when nobody picks up. One search. Every contact. No more applying into the void.
        </p>
        <div className="flex flex-col items-start gap-3 md:items-end">
          <form action="/sign-up" className="flex w-full max-w-md items-center gap-2 rounded-full border border-ink p-1.5 pl-5">
            <label htmlFor="hero-q" className="sr-only">Company name or website</label>
            <input id="hero-q" name="q" placeholder="Try “Zerodha” or swiggy.com" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
            <button className="h-11 shrink-0 rounded-full bg-ink px-5 text-[14px] font-semibold text-sheet hover:bg-ink-soft">Find contacts</button>
          </form>
          <p className="text-[13px] text-muted">Free: 10 emails a day. No card needed.</p>
        </div>
      </div>
      <ProductShot />
    </section>
  );
}

function ProductShot() {
  const rows = [
    { k: "Phone", v: "+91 80 4718 2290", src: "from /contact", score: 92 },
    { k: "Email", v: "careers@kestrel-logistics.in", src: "from /careers", score: 95 },
    { k: "Email", v: "hr@kestrel-logistics.in", src: "guessed, mail server found", score: 45 },
  ];
  return (
    <div className="relative mt-14 md:mt-20" aria-label="What one search returns">
      <div className="overflow-hidden rounded-[28px] bg-ink p-3 md:p-4">
        <div className="flex items-center gap-1.5 px-2 pb-3">
          <span className="size-2.5 rounded-full bg-[#3a3a3a]" />
          <span className="size-2.5 rounded-full bg-[#3a3a3a]" />
          <span className="size-2.5 rounded-full bg-[#3a3a3a]" />
          <span className="ml-3 truncate text-[12px] text-[#8a8a8a]">joblessly.app/app</span>
        </div>
        <div className="grid gap-3 rounded-[18px] bg-sheet p-4 md:grid-cols-[1.4fr_1fr] md:p-6">
          <div>
            <div className="flex h-12 items-center rounded-full border border-line px-5 text-[15px]">
              <span className="caret">Kestrel Logistics</span>
            </div>
            <div className="mt-5 flex items-start justify-between gap-3">
              <div>
                <p className="display text-[34px]">Kestrel Logistics</p>
                <p className="mt-1 text-[14px] text-muted">kestrel-logistics.in. 9 pages read in 14 seconds.</p>
              </div>
              <Badge variant="soft">Awaiting</Badge>
            </div>
            <p className="mt-4 max-w-[60ch] text-[14.5px] leading-relaxed">
              Freight software for mid-size Indian shippers. Bengaluru, about 120 people. Hiring backend and operations roles.
            </p>
            <ul className="mt-4 divide-y divide-line border-y border-line">
              {rows.map((r) => (
                <li key={r.v} className="grid grid-cols-[52px_1fr_auto] items-center gap-3 py-3 text-[14px]">
                  <span className="text-muted">{r.k}</span>
                  <span className="min-w-0">
                    <span className="tabular block truncate font-semibold">{r.v}</span>
                    <span className="block truncate text-[12px] text-muted">{r.src}</span>
                  </span>
                  <span className="tabular text-[13px] font-semibold">{r.score}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col gap-3">
            <Card variant="soft" className="p-5">
              <p className="text-[13px] font-semibold text-muted">Draft</p>
              <p className="mt-2 text-[14px] font-semibold">Backend fresher who already ships freight-style APIs</p>
              <p className="mt-2 line-clamp-4 text-[13.5px] leading-relaxed text-muted">
                Hi Kestrel team, I saw you&rsquo;re moving mid-size shippers off spreadsheets. In my final-year project I built a
                shipment-tracking API in Node and Postgres that handles 40k events a day…
              </p>
            </Card>
            <Card variant="inverse" className="rise p-5 [animation-delay:600ms]">
              <p className="text-[13px] font-semibold text-[#a3a3a3]">Reminder</p>
              <p className="mt-1 text-[17px] font-semibold leading-snug">Call Kestrel Logistics again</p>
              <p className="tabular mt-1 text-[14px] text-[#cfcfcf]">+91 80 4718 2290. Second try, no answer at 11:40.</p>
              <div className="mt-4 flex gap-2">
                <span className="flex h-9 items-center rounded-full bg-sheet px-4 text-[13px] font-semibold text-ink">Call now</span>
                <span className="flex h-9 items-center rounded-full border border-[#444] px-4 text-[13px] font-semibold">In 30 min</span>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function Who() {
  const people = [
    { who: "Fresher.", line: "No referrals yet? Skip the portal queue and reach the people who hire." },
    { who: "Student.", line: "Internship season without 200 open tabs. Search, call, track. Done." },
    { who: "Freelancer.", line: "Find the businesses you want as clients and call the person who decides." },
    { who: "Switching.", line: "New industry, no network in it. Joblessly gives you the numbers to start one." },
  ];
  return (
    <section id="who" className="scroll-mt-20 border-t border-line py-24">
      <div className="mx-auto max-w-7xl px-5">
        <h2 className="display max-w-4xl text-[clamp(2.6rem,6vw,5rem)]">Made for people without a referral.</h2>
        <div className="mt-12 grid gap-3 md:grid-cols-2">
          {people.map((p, i) => (
            <Card key={p.who} variant={i === 0 ? "inverse" : "soft"} className="flex min-h-[260px] flex-col justify-between p-8 md:p-10">
              <p className="display text-[clamp(3rem,6vw,5.2rem)]">{p.who}</p>
              <p className={cx("max-w-md text-[17px] leading-relaxed", i === 0 ? "text-[#cfcfcf]" : "text-muted")}>{p.line}</p>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function Flow() {
  const steps = [
    { t: "Search once.", d: "Type a company name or website. Joblessly finds the official site and checks it loads.", span: "md:col-span-2" },
    { t: "Get every number.", d: "Up to 12 pages read, contact and careers first. Every phone and email, with the page it came from.", span: "md:col-span-4" },
    { t: "No HR email? We try the usual ones.", d: "hr@, careers@, jobs@, info@. Kept only if the company's mail server exists.", span: "md:col-span-3" },
    { t: "Your first email, written.", d: "A 4-line brief on the company, then 120 words from your resume. Never invents experience. You edit before sending.", span: "md:col-span-3" },
    { t: "Sent from your Gmail.", d: "Replies land in your own inbox. The company moves to Awaiting and gets a follow-up date.", span: "md:col-span-3" },
    { t: "Replies sorted. Noise archived.", d: "Interview, assessment, selected, rejected: labelled and moved on your board. Nothing is deleted.", span: "md:col-span-3" },
  ];
  return (
    <section id="how" className="scroll-mt-16 bg-ink py-24 text-sheet">
      <div className="mx-auto max-w-7xl px-5">
        <h2 className="display max-w-4xl text-[clamp(2.6rem,6vw,5rem)]">One search. Six things done for you.</h2>
        <ol className="mt-12 grid gap-3 md:grid-cols-6">
          {steps.map((s, i) => (
            <li key={s.t} className={cx("flex min-h-[220px] flex-col justify-between rounded-card border border-[#262626] p-7", s.span, i === 1 && "bg-sheet text-ink")}>
              <span className={cx("tabular text-[14px] font-semibold", i === 1 ? "text-muted" : "text-[#8a8a8a]")}>{i + 1} of 6</span>
              <div>
                <h3 className="display text-[clamp(1.7rem,2.6vw,2.4rem)]">{s.t}</h3>
                <p className={cx("mt-3 max-w-[52ch] text-[15px] leading-relaxed", i === 1 ? "text-muted" : "text-[#a3a3a3]")}>{s.d}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Callbacks() {
  const chips = ["In 15 min", "In 1 hour", "In 3 hours", "Tomorrow, 10 am"];
  return (
    <section className="mx-auto grid max-w-7xl gap-10 px-5 py-24 md:grid-cols-2 md:items-center">
      <div>
        <h2 className="display text-[clamp(2.6rem,6vw,5rem)]">
          No answer
          <br />
          isn&rsquo;t a no.
        </h2>
        <p className="mt-6 max-w-md text-[18px] leading-relaxed text-muted">
          Most calls don&rsquo;t connect the first time. Tap &ldquo;Didn&rsquo;t pick up&rdquo;, choose when to try again, and Joblessly
          pops up with the number ready to dial.
        </p>
      </div>
      <Card variant="soft" className="p-6 md:p-8">
        <p className="text-[14px] font-semibold text-muted">Monsoon Retail. Called 2:05 pm.</p>
        <p className="display mt-2 text-[34px]">Didn&rsquo;t pick up.</p>
        <p className="mt-5 text-[14px] font-semibold">Call back</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {chips.map((c, i) => (
            <span key={c} className={cx("flex h-10 items-center rounded-full px-4 text-[14px] font-semibold", i === 1 ? "bg-ink text-sheet" : "border border-line-strong bg-sheet")}>
              {c}
            </span>
          ))}
        </div>
        <p className="tabular mt-5 text-[14px] text-muted">Reminder set for 3:05 pm. Attempt 2.</p>
      </Card>
    </section>
  );
}

function Numbers() {
  const n = [
    { v: "12", l: "pages read per company" },
    { v: "10 min", l: "between inbox checks" },
    { v: "0", l: "emails ever deleted" },
    { v: "₹0", l: "to start" },
  ];
  return (
    <section className="border-y border-line">
      <dl className="mx-auto grid max-w-7xl grid-cols-2 px-5 md:grid-cols-4">
        {n.map((x, i) => (
          <div key={x.l} className={cx("py-12", i % 2 === 1 && "pl-6 md:pl-0", i > 0 && "md:border-l md:border-line md:pl-8")}>
            <dt className="sr-only">{x.l}</dt>
            <dd className="display tabular text-[clamp(2.8rem,5vw,4.5rem)]">{x.v}</dd>
            <dd className="mt-2 text-[15px] text-muted">{x.l}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Pricing() {
  const items = [
    { plan: PLANS.free, variant: "plain" as const, detail: ["Unlimited searches", "AI briefs and drafts", "Call-back reminders", "Inbox sorting"], cta: "Start free" },
    { plan: PLANS.pro, variant: "soft" as const, detail: ["Everything in Free", "A 30-day pass", "Pay by UPI or card"], cta: "Get Pro" },
    { plan: PLANS.lifetime, variant: "inverse" as const, detail: ["Everything, for good", "Pay once, never renew", "Up to 300 a day keeps your Gmail safe"], cta: "Get Lifetime" },
  ];
  return (
    <section id="pricing" className="mx-auto max-w-7xl scroll-mt-16 px-5 py-24">
      <h2 className="display text-[clamp(2.6rem,6vw,5rem)]">Start free. Pay when it works.</h2>
      <p className="mt-5 max-w-xl text-[17px] text-muted">Plans count emails you send. Searching, calling, reminders and inbox sorting are always free.</p>
      <div className="mt-12 grid gap-3 md:grid-cols-3">
        {items.map(({ plan, variant, detail, cta }) => {
          const dark = variant === "inverse";
          return (
            <Card key={plan.id} variant={variant} className="flex flex-col p-8">
              <h3 className="text-[18px] font-semibold">{plan.name}</h3>
              <p className="display tabular mt-6 text-[56px]">{plan.priceLabel.replace(" once", "")}</p>
              <p className={cx("mt-2 text-[15px] font-semibold", dark ? "text-[#cfcfcf]" : "text-muted")}>
                {plan.id === "lifetime" ? "One payment. " : ""}
                {plan.blurb}
              </p>
              <ul className={cx("mt-8 flex-1 space-y-3 text-[15px]", dark ? "text-[#e5e5e5]" : "text-ink")}>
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
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="border-t border-line py-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 md:grid-cols-[1fr_1.6fr]">
        <h2 className="display text-[clamp(2.6rem,6vw,5rem)]">Questions.</h2>
        <div className="divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[18px] font-semibold">
                {f.q}
                <span aria-hidden className="text-[24px] leading-none transition-transform group-open:rotate-45">+</span>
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
      <div className="mx-auto max-w-[1400px] rounded-[32px] bg-ink px-6 py-24 text-center text-sheet md:py-32">
        <h2 className="display mx-auto max-w-5xl text-[clamp(3rem,8vw,7rem)]">Your next job is one call away.</h2>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <ButtonLink href="/sign-up" tone="inverse" size="lg">Start free</ButtonLink>
          <ShareButton label="Send to a friend" tone="ghost" className="h-14 px-8 text-[16px] !text-sheet hover:!bg-[#1f1f1f]" />
        </div>
        <p className="mt-5 text-[14px] text-[#8a8a8a]">10 emails a day free. No card needed.</p>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="mx-auto grid w-full max-w-7xl gap-8 px-5 py-14 text-[14px] text-muted md:grid-cols-[1.2fr_1fr_1fr]">
      <div>
        <Wordmark className="text-[28px] text-ink" />
        <p className="mt-2 max-w-xs">For freshers, students, freelancers and career switchers in India.</p>
      </div>
      <p>Joblessly only reads pages a company publishes, follows each site&rsquo;s robots.txt and waits between requests.</p>
      <p>Emails go out from your own Gmail. Your inbox is read only after you allow it, and only to sort replies.</p>
    </footer>
  );
}
