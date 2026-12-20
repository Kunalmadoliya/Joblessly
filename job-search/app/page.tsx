import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { CreditUnitsTable } from "@/components/credit-units";
import { ShareButton } from "@/components/share";
import { ButtonLink, Wordmark, cx } from "@/components/ui";
import { PLAN_INCLUDES, PLANS, planPoints } from "@/lib/billing/plans";
import { SITE } from "@/lib/site";

const at = (i: number) => ({ "--i": i }) as CSSProperties;
const tilt = (deg: number, delay = 0) => ({ "--r": `${deg}deg`, "--d": `${delay}ms` }) as CSSProperties;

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
    q: "Do you save my Gmail?",
    a: "No. Your emails stay in Gmail. For the mail we sort, we keep only the sender, the subject and Gmail's one-line preview. Disconnect Gmail in Profile and that is deleted too.",
  },
  {
    q: "How do credits work?",
    a: "Free gives you 10 company searches, 3 AI email drafts and 2 resume scans, one time. Sending emails and seeing phone numbers are always free. For more, get a 30-day pass: Student ₹199, Pro ₹499 or Power ₹999. Passes never auto-renew.",
  },
  {
    q: "Was this really built by AI?",
    a: "Yes, the code and the words. Which is the point: AI is great at the boring parts of a job search. It still can't pick up a phone and sound like you.",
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
        <Workflow />
        <Ticker />
        <Who />
        <Privacy />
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
    <div className="sticky top-3 z-30 px-3">
      <header className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 rounded-full border border-line bg-sheet/80 pl-5 pr-2 shadow-[0_10px_30px_-18px_rgb(16_32_52/0.35)] backdrop-blur-md">
        <Link href="/" aria-label="Joblessly home">
          <Wordmark className="text-[22px]" />
        </Link>
        <nav className="hidden items-center gap-1 text-[14px] md:flex" aria-label="Main">
          <a href="#how" className="rounded-full px-3.5 py-2 font-semibold text-muted transition-colors hover:text-ink">How it works</a>
          <a href="#who" className="rounded-full px-3.5 py-2 font-semibold text-muted transition-colors hover:text-ink">Who it&rsquo;s for</a>
          <a href="#privacy" className="rounded-full px-3.5 py-2 font-semibold text-muted transition-colors hover:text-ink">Privacy</a>
          <a href="#pricing" className="rounded-full px-3.5 py-2 font-semibold text-muted transition-colors hover:text-ink">Pricing</a>
        </nav>
        <div className="flex items-center gap-1">
          <Link href="/sign-in" className="rounded-full px-3.5 py-2 text-[14px] font-semibold">Sign in</Link>
          <ButtonLink href="/sign-up" className="rounded-full">Start free</ButtonLink>
        </div>
      </header>
    </div>
  );
}

function Sticker({ className, style, children }: { className: string; style: CSSProperties; children: ReactNode }) {
  return (
    <div aria-hidden style={style} className={cx("float on-color absolute hidden rounded-[20px] px-4 py-3 text-left shadow-[0_18px_40px_-22px_rgb(16_32_52/0.55)] xl:block", className)}>
      {children}
    </div>
  );
}

function Hero() {
  const words = ["first job?", "internship?", "placement?", "interview?"];
  return (
    <section className="relative mx-auto max-w-7xl px-5 pb-20 pt-20 text-center md:pb-28 md:pt-28">
      <Sticker className="left-6 top-24 bg-sun" style={tilt(-7)}>
        <p className="text-[12px] font-semibold text-muted">Found on /contact</p>
        <p className="text-[16px] font-bold">Office phone</p>
      </Sticker>
      <Sticker className="right-4 top-32 bg-rose" style={tilt(6, 600)}>
        <p className="text-[12px] font-semibold text-muted">Mail server found</p>
        <p className="text-[16px] font-bold">hr@kestrel.in ✓</p>
      </Sticker>
      <Sticker className="bottom-24 left-16 bg-mint" style={tilt(5, 1200)}>
        <p className="text-[12px] font-semibold text-muted">Didn&rsquo;t pick up</p>
        <p className="text-[16px] font-bold">Call back in 15 min</p>
      </Sticker>
      <Sticker className="bottom-32 right-14 bg-peach" style={tilt(-5, 300)}>
        <p className="text-[12px] font-semibold text-muted">Reply sorted</p>
        <p className="text-[16px] font-bold">Interview on Thursday?</p>
      </Sticker>

      <h1 className="display relative text-[clamp(3.2rem,10vw,9rem)]">
        <span className="sr-only">AI took your first job? Stop applying. Start calling.</span>
        <span aria-hidden className="rise block" style={at(0)}>AI took your</span>
        <span aria-hidden className="rise mt-2 block" style={at(1)}>
          <span className="inline-block -rotate-2 rounded-[0.22em] bg-brand px-[0.2em] pb-[0.06em] text-on-brand shadow-[0_0.12em_0_rgb(16_32_52/0.9)]">
            <span className="rotator center">
              <span>
                {[...words, words[0]].map((w, i) => (
                  <span key={i}>{w}</span>
                ))}
              </span>
            </span>
          </span>
        </span>
      </h1>

      <p className="rise mx-auto mt-10 max-w-[38ch] text-[clamp(1.1rem,1.9vw,1.45rem)] leading-snug text-muted" style={at(2)}>
        Portals and AI filters reject freshers before a person reads a line. <span className="text-ink">Joblessly gets you to the person who hires.</span>
      </p>

      <div className="rise mx-auto mt-9 flex max-w-xl flex-col items-center gap-3" style={at(3)}>
        <form action="/sign-up" className="flex w-full items-center gap-2 rounded-full border-2 border-ink bg-sheet p-1.5 pl-5 shadow-[0_6px_0_var(--color-ink)] transition-[box-shadow] duration-150 focus-within:shadow-[0_6px_0_var(--color-ink),0_0_0_6px_color-mix(in_srgb,var(--color-brand)_22%,transparent)]">
          <label htmlFor="hero-q" className="sr-only">Company name or website</label>
          <input id="hero-q" name="q" placeholder="Type a company you like" className="h-11 min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted" />
          <button className="h-11 shrink-0 rounded-full bg-brand px-5 text-[14px] font-semibold text-on-brand transition-[background-color,transform] duration-150 hover:bg-brand-soft active:scale-[0.97]">
            Find contacts
          </button>
        </form>
        <p className="text-[13px] text-muted">Free credits to start. No card.</p>
      </div>
    </section>
  );
}

const n = (i: number) => ({ "--n": i }) as CSSProperties;
const o = (ms: number) => ({ "--o": `${ms}ms` }) as CSSProperties;

function Workflow() {
  const steps = [
    { you: true, t: "Type a company.", d: "Any company you would like to work at." },
    { you: false, t: "Get every number and email.", d: "Read from the company’s own pages, with where each one was found." },
    { you: false, t: "Your first email, drafted.", d: "From your resume and a short brief on the company." },
    { you: true, t: "Edit it. Send from Gmail.", d: "It goes from your own address, so replies come to you." },
    { you: false, t: "Replies sorted for you.", d: "Interviews up top, newsletters archived, your board updated." },
    { you: true, t: "Call. Then call back.", d: "Nobody picked up? Pick a time and get a reminder." },
  ];
  return (
    <section id="how" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-24">
      <h2 className="display reveal mx-auto max-w-4xl text-center text-[clamp(2.4rem,5.6vw,4.8rem)]">What you do. What it does.</h2>
      <p className="reveal mx-auto mt-5 max-w-xl text-center text-[17px] text-muted">Six steps from a company name to a phone call. Three of them are yours.</p>

      <div className="mt-16 grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-center">
        <ol>
          {steps.map((s, i) => (
            <li key={s.t} style={n(i)} className="flow-step relative grid grid-cols-[44px_minmax(0,1fr)] gap-4 py-4">
              <span className={cx("display grid size-11 place-items-center rounded-full text-[18px]", s.you ? "on-color bg-sun" : "bg-brand text-on-brand")}>{i + 1}</span>
              <div>
                <p className="text-[13px] font-semibold text-muted">{s.you ? "You" : "Joblessly"}</p>
                <h3 className="display mt-0.5 text-[clamp(1.35rem,2vw,1.75rem)]">{s.t}</h3>
                <p className="mt-1 text-[15px] leading-relaxed text-muted">{s.d}</p>
              </div>
              <span className="absolute bottom-0 left-[60px] right-0 h-[2px] overflow-hidden rounded-full bg-line" aria-hidden>
                <span className="flow-bar block h-full bg-brand" />
              </span>
            </li>
          ))}
        </ol>

        <div aria-hidden className="relative overflow-hidden rounded-[32px] border border-line bg-sheet shadow-[0_40px_80px_-40px_rgb(16_32_52/0.45)]">
          <div className="flex items-center gap-1.5 border-b border-line px-5 py-3.5">
            <span className="size-3 rounded-full bg-rose" />
            <span className="size-3 rounded-full bg-sun" />
            <span className="size-3 rounded-full bg-mint" />
            <span className="ml-3 text-[12.5px] font-semibold text-muted">joblessly.app</span>
          </div>
          <div className="relative h-[440px] md:h-[480px]">
            <div className="flow-pane flex flex-col justify-center p-6 md:p-10" style={n(0)}>
              <p className="text-[14px] font-semibold text-muted">Who are you calling today?</p>
              <div className="mt-3 flex h-16 items-center rounded-full border-2 border-ink px-6 text-[22px] font-semibold">
                <span className="flow-type inline-block whitespace-nowrap" style={o(300)}>Kestrel Logistics</span>
                <span className="caret" />
              </div>
              <ul className="mt-6 space-y-2.5 text-[15px]">
                <li className="flow-item flex items-center gap-3" style={o(1200)}><span className="grid size-6 place-items-center rounded-full bg-mint text-[13px] text-night">✓</span>Official site found: kestrel-logistics.in</li>
                <li className="flow-item flex items-center gap-3" style={o(1700)}><span className="grid size-6 place-items-center rounded-full bg-sun text-[13px] text-night">…</span>Reading /contact, /careers, /team</li>
              </ul>
            </div>

            <div className="flow-pane flex flex-col justify-center p-6 md:p-10" style={n(1)}>
              <p className="display text-[clamp(1.8rem,3vw,2.6rem)]">Kestrel Logistics</p>
              <p className="text-[14px] text-muted">9 pages read in 14 seconds</p>
              <ul className="mt-5 divide-y divide-line border-y border-line">
                {[
                  ["Phone", "Office line, tap to call", "/contact"],
                  ["Email", "careers@kestrel-logistics.in", "/careers"],
                  ["Email", "priya.n@kestrel-logistics.in", "/team"],
                  ["Guess", "hr@kestrel-logistics.in", "mail server found"],
                ].map(([k, v, src], j) => (
                  <li key={v} className="flow-item grid grid-cols-[56px_minmax(0,1fr)] items-center gap-3 py-3 text-[14.5px]" style={o(300 + j * 250)}>
                    <span className="text-muted">{k}</span>
                    <span className="min-w-0">
                      <span className="tabular block truncate font-semibold">{v}</span>
                      <span className="block truncate text-[12.5px] text-muted">{src}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flow-pane flex flex-col justify-center p-6 md:p-10" style={n(2)}>
              <p className="text-[13px] font-semibold text-muted">To priya.n@kestrel-logistics.in</p>
              <p className="mt-2 text-[20px] font-semibold">Backend fresher who ships freight APIs</p>
              <div className="mt-4 space-y-1.5 text-[16px] leading-relaxed text-muted">
                <p className="flow-type" style={o(200)}>Hi Priya, I saw Kestrel is moving shippers</p>
                <p className="flow-type" style={o(1000)}>off spreadsheets. My final-year project is a</p>
                <p className="flow-type" style={o(1800)}>tracking API that handles 40k events a day.</p>
              </div>
              <p className="flow-item mt-6 w-fit rounded-full bg-paper px-3.5 py-1.5 text-[13px] font-semibold" style={o(2300)}>Drafted by AI. Edit anything.</p>
            </div>

            <div className="flow-pane flex flex-col items-center justify-center p-6 text-center md:p-10" style={n(3)}>
              <div className="relative">
                <span className="flex h-14 items-center gap-3 rounded-full bg-brand px-7 text-[17px] font-semibold text-on-brand">
                  Send from Gmail
                  <svg viewBox="0 0 24 24" className="flow-fly size-5" fill="currentColor"><path d="M2 21 23 12 2 3v7l15 2-15 2z" /></svg>
                </span>
              </div>
              <p className="flow-item display mt-8 text-[clamp(1.8rem,3vw,2.6rem)]" style={o(1300)}>Sent.</p>
              <p className="flow-item mt-2 text-[16px] text-muted" style={o(1600)}>Kestrel Logistics moved to Awaiting. Follow-up in 5 days.</p>
            </div>

            <div className="flow-pane flex flex-col justify-center p-6 md:p-10" style={n(4)}>
              <p className="text-[14px] font-semibold text-muted">Inbox, sorted</p>
              <ul className="mt-3 divide-y divide-line">
                {[
                  ["Kestrel Logistics", "Interview on Thursday?", "Interview", false],
                  ["Monsoon Retail", "Your assessment link", "Assessment", false],
                  ["Daily Job Digest", "50 new jobs for you", "Archived", true],
                  ["Course Sale", "Last day: 90% off", "Archived", true],
                ].map(([f, sub, tag, junk], j) => (
                  <li key={String(f)} className="flow-item flex items-center justify-between gap-3 py-3.5" style={o(200 + j * 250)}>
                    <span className={cx("min-w-0", junk && "text-muted")}>
                      <span className="block truncate text-[15px] font-semibold">{f}</span>
                      <span className={cx("block truncate text-[13.5px] text-muted", junk && "line-through")}>{sub}</span>
                    </span>
                    <span className={cx("shrink-0 rounded-full px-3 py-1 text-[12.5px] font-semibold", junk ? "border border-line text-muted" : "on-color bg-mint")}>{tag}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flow-pane flex flex-col justify-center p-6 md:p-10" style={n(5)}>
              <p className="text-[14px] font-semibold text-muted">Called Kestrel Logistics, 2:05 pm</p>
              <p className="display mt-2 text-[clamp(1.8rem,3vw,2.6rem)]">Didn&rsquo;t pick up.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                {["In 15 min", "In 1 hour", "Tomorrow, 10 am"].map((c, j) => (
                  <span key={c} className={cx("flow-item flex h-10 items-center rounded-full px-4 text-[14px] font-semibold", j === 0 ? "bg-brand text-on-brand" : "border border-line-strong")} style={o(300 + j * 120)}>
                    {c}
                  </span>
                ))}
              </div>
              <div className="flow-item on-color mt-7 rounded-[22px] bg-sun p-5" style={o(1500)}>
                <p className="flex items-center gap-2 text-[13px] font-semibold text-muted">
                  <span className="ping size-2 rounded-full bg-brand text-brand" />
                  2:20 pm. Call-back due.
                </p>
                <p className="mt-1 text-[18px] font-semibold">Call Kestrel Logistics again</p>
                <p className="text-[14px] text-muted">Number from their contact page</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Ticker() {
  const no = ["Auto-rejected", "2 years experience required", "Referral only", "Position filled", "Seen, no reply", "ATS score: 41", "We’ll keep your CV on file", "Ghosted"];
  const colors = ["bg-sun", "bg-rose", "bg-mint", "bg-peach", "bg-sage"];
  return (
    <section aria-label="What portals tell freshers" className="py-20">
      <h2 className="display reveal mx-auto max-w-4xl px-5 text-center text-[clamp(2.4rem,5.6vw,4.8rem)]">The portal said no before a person saw you.</h2>
      <div className="mt-12 -rotate-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_6%,#000_94%,transparent)]" aria-hidden>
        <div className="marquee gap-3">
          {[...no, ...no].map((t, i) => (
            <span key={i} className={cx("on-color flex h-16 shrink-0 items-center rounded-full px-7 text-[20px] font-semibold line-through decoration-2", colors[i % colors.length])}>
              {t}
            </span>
          ))}
        </div>
      </div>
      <p className="reveal mx-auto mt-12 max-w-7xl px-5 text-center text-[clamp(1.3rem,2.2vw,1.8rem)] font-semibold">A phone call skips all of it.</p>
    </section>
  );
}

function Who() {
  const words = ["Freshers.", "Students.", "Freelancers.", "Switchers."];
  return (
    <section id="who" className="who-track relative scroll-mt-24 px-5 text-center">
      <div className="who-stage flex flex-col items-center justify-center py-24">
        <p className="text-[15px] font-semibold text-muted">Made for people without a referral</p>
        <h2 className="display mt-6 max-w-6xl text-[clamp(3rem,9vw,8.4rem)]">
          {words.map((w) => (
            <span key={w} className="who-word block">
              {w}
            </span>
          ))}
        </h2>
        <p className="mx-auto mt-8 max-w-2xl text-[clamp(1.05rem,1.6vw,1.3rem)] leading-relaxed text-muted">
          No experience to show an ATS, no senior to refer you, and every portal wants two years. Skip the queue and talk to the people who hire.
        </p>
      </div>
    </section>
  );
}

const KEEP = [
  ["Sender, subject and a one-line preview", "Only for mail we sort, so your Inbox page works."],
  ["Emails you send through Joblessly", "So you can see what went to whom."],
  ["Your resume and profile", "So drafts sound like you. Edit or clear it any time."],
  ["Short memories for drafts", "Facts from your resume, notes you gave drafts, and which emails got replies. Forget any of them in Profile."],
  [
    "Public company details, shared",
    "When you search a company, its public details (name, website, and HR mailboxes or numbers listed on its own site) may join a shared company directory. Never who you are, your notes or your emails, and nothing read from your Gmail.",
  ],
];
const NEVER = [
  ["Your full emails", "They stay in Gmail. We read a message only to sort it."],
  ["Attachments", "Never downloaded, never stored."],
  ["Your Google password", "Google signs you in. We get a key you can revoke."],
  ["Anything deleted", "Spam is archived under a label. You can open it any time."],
];

function Privacy() {
  return (
    <section id="privacy" className="scroll-mt-24 py-24">
      <div className="mx-auto max-w-6xl px-5">
        <h2 className="display reveal text-center text-[clamp(2.4rem,5.5vw,4.6rem)]">Your Gmail stays yours.</h2>
        <p className="reveal mx-auto mt-5 max-w-2xl text-center text-[17px] text-muted">
          Here is everything Joblessly keeps, and everything it doesn&rsquo;t. Disconnect Gmail in Profile and the mail data goes with it.
        </p>
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
          <div className="reveal rounded-card border-2 border-brand p-7 md:p-9">
            <h3 className="text-[20px] font-semibold">We never keep</h3>
            <ul className="mt-6 space-y-5">
              {NEVER.map(([t, d]) => (
                <li key={t} className="flex gap-4">
                  <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-[14px] font-bold text-on-brand">✕</span>
                  <div><p className="font-semibold">{t}</p><p className="text-[14px] text-muted">{d}</p></div>
                </li>
              ))}
            </ul>
          </div>
          <div className="reveal rounded-card border border-line bg-paper p-7 md:p-9">
            <h3 className="text-[20px] font-semibold">We keep, and why</h3>
            <ul className="mt-6 space-y-5">
              {KEEP.map(([t, d]) => (
                <li key={t} className="flex gap-4">
                  <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full border border-line-strong bg-sheet text-[14px] font-bold">✓</span>
                  <div><p className="font-semibold">{t}</p><p className="text-[14px] text-muted">{d}</p></div>
                </li>
              ))}
            </ul>
            <p className="mt-7 border-t border-line pt-5 text-[13px] text-muted">
              When the sorter can&rsquo;t tell what an email is, its text goes to OpenAI once to decide. Payments go through Razorpay; we never see your card.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

function Pricing() {
  const items = [
    { plan: PLANS.free, detail: planPoints(PLANS.free), cta: "Start free" },
    { plan: PLANS.student, detail: planPoints(PLANS.student), cta: "Get Student" },
    { plan: PLANS.pro, detail: planPoints(PLANS.pro), cta: "Get Pro" },
    { plan: PLANS.power, detail: planPoints(PLANS.power), cta: "Get Power" },
  ];
  return (
    <section id="pricing" className="scroll-mt-24 py-24">
      <div className="mx-auto max-w-7xl px-5">
        <h2 className="display reveal text-center text-[clamp(2.6rem,6vw,5.2rem)]">Start free. Pay when it works.</h2>
        <p className="reveal mx-auto mt-5 max-w-xl text-center text-[17px] text-muted">Try it free. Paid plans last 30 days and never auto-renew.</p>
        <div className="mt-12 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-4">
          {items.map(({ plan, detail, cta }) => {
            const featured = plan.id === "pro";
            return (
              <article
                key={plan.id}
                className={cx(
                  "reveal flex flex-col rounded-card border bg-sheet p-7",
                  featured ? "border-brand shadow-[0_0_0_1px_var(--color-brand),0_24px_48px_-28px_rgb(10_114_232/0.5)]" : "border-line",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[16px] font-medium text-muted">{plan.name}</h3>
                  {featured && <span className="text-[13px] font-semibold text-brand">Most popular</span>}
                </div>
                <p className="display tabular mt-4 text-[52px]">{plan.priceLabel}</p>
                <p className="mt-1 text-[14px] text-muted">{plan.id === "free" ? "One time" : "For 30 days"}</p>
                <ul className="mt-7 flex-1 space-y-3 border-t border-line pt-6 text-[14px] leading-snug">
                  {detail.map((d) => (
                    <li key={d} className="flex gap-3">
                      <span aria-hidden className="font-semibold text-brand">✓</span>
                      {d}
                    </li>
                  ))}
                </ul>
                <Link
                  href={plan.id === "free" ? "/sign-up" : `/sign-up?plan=${plan.id}`}
                  className={cx(
                    "mt-8 flex h-12 items-center justify-center rounded-full text-[15px] font-medium transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]",
                    featured ? "bg-brand text-on-brand hover:bg-brand-soft" : "border border-line-strong hover:border-ink/40 hover:bg-paper",
                  )}
                >
                  {cta}
                </Link>
              </article>
            );
          })}
        </div>
        <p className="reveal mt-5 text-center text-[14px] text-muted">Emails are sent from your own Gmail. Paid credits reset every 30 days.</p>
        <div className="reveal mt-4 rounded-card border border-line bg-sheet p-7">
          <h3 className="mb-4 text-[16px] font-semibold">What counts as what</h3>
          <CreditUnitsTable />
        </div>
        <div className="reveal mt-4 rounded-card border border-line bg-paper/50 p-7">
          <h3 className="text-[16px] font-semibold">Free on every plan</h3>
          <ul className="mt-6 grid gap-x-8 gap-y-3 text-[15px] sm:grid-cols-2 lg:grid-cols-3">
            {PLAN_INCLUDES.map((d) => (
              <li key={d} className="flex gap-3">
                <span aria-hidden className="text-muted">✓</span>
                {d}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function Faq() {
  return (
    <section className="py-24">
      <div className="mx-auto max-w-3xl px-5">
        <h2 className="display reveal mb-10 text-center text-[clamp(2.6rem,6vw,5.2rem)]">Questions.</h2>
        <div className="divide-y divide-line border-y border-line">
          {FAQ.map((f) => (
            <details key={f.q} name="faq" className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 text-[17px] font-semibold">
                {f.q}
                <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-paper text-[20px] leading-none transition-transform duration-200 group-open:rotate-45">+</span>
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
      <div className="on-brand reveal relative mx-auto max-w-[1400px] overflow-hidden rounded-[36px] bg-brand px-6 py-24 text-center md:py-32">
        <h2 className="display relative mx-auto max-w-5xl text-[clamp(3rem,8vw,7rem)]">AI can&rsquo;t take a phone call. You can.</h2>
        <div className="relative mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link href="/sign-up" className="flex h-14 items-center rounded-full bg-sun px-8 text-[16px] font-semibold text-night shadow-[0_5px_0_rgb(16_32_52/0.85)] transition-transform duration-150 active:translate-y-[3px] active:shadow-[0_2px_0_rgb(16_32_52/0.85)]">
            Start free
          </Link>
          <ShareButton label="Send to a friend" tone="ghost" className="h-14 rounded-full border-2 border-rim px-8 text-[16px] !text-on-brand hover:!bg-brand-soft" />
        </div>
        <p className="relative mt-5 text-[14px] text-muted">Free credits to start. No card needed.</p>
      </div>
    </section>
  );
}

const FOOTER = [
  { title: "Product", links: [["How it works", "#how"], ["Who it’s for", "#who"], ["Pricing", "#pricing"]] },
  { title: "Account", links: [["Sign in", "/sign-in"], ["Start free", "/sign-up"]] },
  { title: "Trust", links: [["Privacy policy", "/privacy"], ["Terms of service", "/terms"]] },
] as const;

function Footer() {
  return (
    <footer>
      <div className="mx-auto w-full max-w-6xl px-5 pb-10 pt-20 text-[14px] text-muted">
        <div className="grid gap-10 sm:grid-cols-3 md:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <div className="sm:col-span-3 md:col-span-1">
            <Wordmark className="text-[22px] text-ink" />
            <p className="mt-3 max-w-[34ch] leading-relaxed">Phone numbers and HR emails for freshers, students and career switchers in India.</p>
          </div>
          {FOOTER.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="text-[13px] font-semibold text-ink">{col.title}</p>
              <ul className="mt-4 space-y-3">
                {col.links.map(([label, href]) => (
                  <li key={label}>
                    {href.startsWith("/") ? (
                      <Link href={href} className="transition-colors hover:text-ink">{label}</Link>
                    ) : (
                      <a href={href} className="transition-colors hover:text-ink">{label}</a>
                    )}
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-14 flex flex-col gap-2 border-t border-line pt-6 text-[13px] md:flex-row md:items-center md:justify-between md:gap-8">
          <p>&copy; Joblessly</p>
          <p>Reads only public company pages. Emails go out from your own Gmail.</p>
        </div>
      </div>
    </footer>
  );
}
