"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Logo, cx } from "@/components/ui";
import { CompanyMark, MiniBoard, moveCard } from "./mini-board";
import { ResumePage } from "./resume-page";
import { useAutoplay } from "./use-autoplay";

const VIEWS = ["Find contacts", "Send email", "Track companies"];
const COMPANY = "facebook.com";
const KNOWN = /^(https?:\/\/)?(www\.)?(meta|facebook)(\.com)?\/?$/i;
const GUESSED = "jobs@meta.com";
const CONTACTS = [
  { value: "press@meta.com", tag: "Official" },
  { value: "metacareers.com", tag: "Careers page", href: "https://www.metacareers.com" },
  { value: GUESSED, tag: "Guessed" },
];
const BODY = `Hi team,

My name is Aarav Sharma, a 2026 computer science graduate. I’m looking for a frontend developer role at Meta.

I work with React and TypeScript, and my final year project is a live order tracking app. My resume is attached.

Is your team hiring freshers? I’m free for a short call any day this week.

Thank you,
Aarav Sharma`;
const START = [["Swiggy", "TCS", "Meta"], ["Airtel"], ["Razorpay"], ["PhonePe"]];
const ICONS = [
  "M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z",
  "M3.5 6h17v12.5h-17zM4 7l8 6.5L20 7",
  "M4 4h4.5v16H4zM10 4h4.5v11H10zM16 4h4.5v7H16z",
];

const btn = "inline-flex h-10 shrink-0 max-[359px]:px-2.5 max-[359px]:text-[13.5px] items-center justify-center whitespace-nowrap rounded-[11px] px-3.5 text-[14.5px] font-medium transition-[background-color,transform] duration-150 active:scale-[0.97] sm:px-[18px] sm:text-[15.5px]";
const primary = cx(btn, "bg-brand text-on-brand hover:bg-brand-soft");
const outline = cx(btn, "shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-paper");

type Act = "write" | "draft" | "attach" | "send" | "board" | "move" | "leave" | "reset" | "type" | "find";
type Cue = { at: string; wait: number; act: Act; upTo?: number };
const WORDS = BODY.split(/(?<=\s)/);

/* What the demo points at, how long it stays there, and what it does next. It loops. */
const CUES: Cue[] = [
  { at: "write", wait: 1300, act: "write" },
  ...WORDS.map((_, i): Cue => ({ at: "email", wait: 50, act: "draft", upTo: i + 1 })),
  { at: "attach", wait: 1000, act: "attach" },
  { at: "send", wait: 1500, act: "send" },
  { at: "send", wait: 1300, act: "board" },
  { at: "Meta", wait: 1000, act: "move" },
  { at: "col3", wait: 1700, act: "leave" },
  { at: "field", wait: 600, act: "reset" },
  ...[...COMPANY].map((_, i): Cue => ({ at: "field", wait: 70, act: "type", upTo: i + 1 })),
  { at: "find", wait: 750, act: "find" },
  { at: "find", wait: 1300, act: "reset" },
];
const CLICKS: Act[] = ["write", "attach", "send", "move", "find"];

type Lookup = "idle" | "busy" | "found" | "unknown";

/** The product in miniature. It plays on a loop, and is the visitor's the moment they touch it. */
export function HeroDemo() {
  const [view, setView] = useState(0);
  const [query, setQuery] = useState(COMPANY);
  // Opens on the finished contact list, so the first paint already shows the product.
  const [lookup, setLookup] = useState<Lookup>("found");
  const [to, setTo] = useState(GUESSED);
  const [body, setBody] = useState(BODY);
  const [attached, setAttached] = useState(true);
  const [sent, setSent] = useState(false);
  const [cols, setCols] = useState(START);

  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const email = useRef<HTMLTextAreaElement>(null);
  const lookupTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const auto = useAutoplay(root, 0.55, () => {
    setView(0);
    setQuery(COMPANY);
    setLookup("found");
    setSent(false);
    setBody(BODY);
    setAttached(true);
    setCols(START);
    setStep(0);
  });
  const running = auto.running && !paused;

  const find = (q: string) => {
    if (!q.trim()) return field.current?.focus();
    setLookup("busy");
    clearTimeout(lookupTimer.current);
    lookupTimer.current = setTimeout(() => setLookup(KNOWN.test(q.trim()) ? "found" : "unknown"), 650);
  };
  const write = (address: string) => {
    setTo(address);
    setBody(BODY);
    setAttached(true);
    setSent(false);
    setView(1);
  };
  const send = () => {
    setSent(true);
    setCols((c) => moveCard(c, "Meta", 2)); // like the app: an emailed company waits for its reply
  };

  const perform = useEffectEvent(({ act, upTo = 0 }: Cue) => {
    if (act === "write") {
      write(GUESSED);
      setBody("");
      setAttached(false);
    } else if (act === "draft") setBody(WORDS.slice(0, upTo).join(""));
    else if (act === "attach") setAttached(true);
    else if (act === "send") send();
    else if (act === "board") setView(2);
    else if (act === "move") setCols((c) => moveCard(c, "Meta", 3));
    else if (act === "leave") {
      setQuery("");
      setLookup("idle");
      setView(0);
    } else if (act === "reset") {
      setCols(START);
      setSent(false);
    } else if (act === "type") setQuery(COMPANY.slice(0, upTo));
    else find(COMPANY);
    setStep((s) => (s + 1) % CUES.length);
  });

  useEffect(() => () => clearTimeout(lookupTimer.current), []);

  useEffect(() => {
    if (!running) return;
    const cue = CUES[step];
    const box = screen.current?.getBoundingClientRect();
    const target = [...(screen.current?.querySelectorAll(`[data-t="${cue.at}"]`) ?? [])].find((el) => !el.closest("[inert]"))?.getBoundingClientRect();
    if (box && target && cursor.current) {
      cursor.current.style.transform = `translate(${target.left - box.left + target.width * 0.62}px, ${target.top - box.top + Math.min(target.height * 0.6, 112)}px)`;
    }
    const t = setTimeout(() => perform(cue), cue.wait);
    return () => clearTimeout(t);
  }, [running, step]);

  // On small screens the email is longer than its box, so it follows the last word.
  useEffect(() => {
    if (running && email.current) email.current.scrollTop = email.current.scrollHeight;
  }, [running, body]);

  const take = () => {
    auto.take();
    // A half-written draft is finished for them, so they never inherit a broken sentence.
    if (running && view === 1) {
      setBody(BODY);
      setAttached(true);
    }
  };
  const show = (i: number) => {
    take();
    if (i === 1 && sent) write(GUESSED);
    if (i === 0 && lookup !== "found") {
      setQuery(COMPANY);
      setLookup("found");
    }
    setView(i);
  };

  return (
    <div ref={root} id="how" className="scroll-mt-24">
      <div role="group" aria-label="Choose what the demo shows" className="mx-auto mb-7 flex gap-0.5 rounded-[14px] sm:w-max sm:gap-1 bg-line/60 p-1">
        {VIEWS.map((label, i) => (
          <button key={label} type="button" aria-pressed={i === view} onClick={() => show(i)} className={cx("h-10 max-sm:h-11 rounded-[11px] flex-auto whitespace-nowrap text-[13.5px] max-[359px]:text-[11.5px] font-medium transition-[background-color,color,box-shadow] duration-150 sm:h-11 sm:px-5 sm:text-[16px]", i === view ? "bg-sheet text-ink shadow-[0_1px_3px_rgb(16_32_52/0.12)]" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>

          <div
            ref={screen}
            role="region"
            aria-label="Joblessly demo"
            className="ld-screen"
            onPointerDownCapture={take}
            onKeyDownCapture={take}
          >
            <div className="flex items-center gap-2 pl-5 pr-3">
              <i className="size-3 rounded-full bg-[#ff5f57]" />
              <i className="size-3 rounded-full bg-[#febc2e]" />
              <i className="size-3 rounded-full bg-[#28c840]" />
              {!auto.still && (
                <button type="button" onPointerDownCapture={(e) => e.stopPropagation()} onClick={() => setPaused((x) => !x)} aria-label={paused ? "Play the demo" : "Pause the demo"} className="ml-auto grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-paper hover:text-ink">
                  <svg viewBox="0 0 16 16" className="size-3" fill="currentColor" aria-hidden><path d={paused ? "M4 2.5v11l9-5.5z" : "M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z"} /></svg>
                </button>
              )}
            </div>
            <div className="flex min-h-0">
              <div aria-hidden className="hidden w-[76px] shrink-0 flex-col items-center gap-2.5 pt-2 text-muted sm:flex">
                <Logo className="mb-3 w-[30px]" />
                {[0, 2, 1].map((i) => (
                  <span key={i} className={cx("grid size-11 place-items-center rounded-xl transition-colors duration-200", i === view && "bg-brand-tint text-brand-soft")}>
                    <svg viewBox="0 0 24 24" className="size-[22px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[i]} /></svg>
                  </span>
                ))}
              </div>

              <div className="relative min-w-0 flex-1 overflow-hidden bg-paper sm:rounded-tl-2xl">
                <div className="ld-view" data-show={view === 0 || undefined} inert={view !== 0}>
                  <form
                    className="flex h-[60px] shrink-0 items-center gap-2 rounded-2xl bg-sheet pl-4 pr-2 sm:pl-5 sm:pr-2.5 focus-within:shadow-[inset_0_0_0_1.5px_var(--color-brand)]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      find(query);
                    }}
                  >
                    <input ref={field} data-t="field" aria-label="Company or website" placeholder="Company or website" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted sm:text-[18px]" />
                    <button data-t="find" className={primary}>{lookup === "busy" ? "Finding…" : "Find contacts"}</button>
                  </form>

                  <div role="status" className="mt-5">
                    {lookup === "found" && (
                      <>
                        <div className="ld-in mb-4 flex items-center gap-3.5">
                          <CompanyMark name="Meta" className="size-11 rounded-xl" />
                          <div>
                            <p className="text-[18px] font-medium leading-snug">Meta</p>
                            <p className="text-[14.5px] leading-snug text-muted">facebook.com</p>
                          </div>
                          <span className="ml-auto text-[14.5px] font-medium text-muted">{CONTACTS.length} found</span>
                        </div>
                        <ul className="grid grid-cols-[minmax(0,1fr)] gap-2.5">
                          {CONTACTS.map((c, i) => (
                            <li key={c.value} className="ld-in flex min-h-[66px] items-center gap-3 rounded-2xl bg-sheet py-2 pl-4 pr-3 max-[359px]:gap-2 max-[359px]:pl-3 max-[359px]:pr-2 sm:pl-5" style={{ animationDelay: `${60 + i * 70}ms` }}>
                              <span className="flex min-w-0 flex-1 flex-col items-start gap-x-3 sm:flex-row sm:items-center">
                                <span className="max-w-full text-[15.5px] font-medium [overflow-wrap:anywhere] max-[359px]:text-[13.5px] sm:text-[16.5px]">{c.value}</span>
                                <span className={cx("text-[13.5px] font-medium sm:rounded-lg sm:px-2.5 sm:py-1", c.tag === "Guessed" ? "text-muted sm:bg-paper" : "text-brand-soft sm:bg-brand-tint")}>{c.tag}</span>
                              </span>
                              {c.href ? (
                                <a className={outline} href={c.href} target="_blank" rel="noopener nofollow">Open</a>
                              ) : (
                                <button type="button" data-t={c.value === GUESSED ? "write" : undefined} className={outline} onClick={() => write(c.value)}>Write email</button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    {lookup === "unknown" && (
                      <div className="ld-in rounded-xl bg-sheet px-5 py-9 text-center">
                        <p className="text-[18px] font-medium">This demo only knows Meta</p>
                        <p className="mx-auto mt-1 max-w-[36ch] text-[15.5px] text-muted">Create a free account to look up any company.</p>
                        <Link href={`/sign-up?q=${encodeURIComponent(query.trim())}`} className={cx(primary, "mt-4")}>Search it for free</Link>
                      </div>
                    )}
                    {lookup === "busy" && <p className="py-16 text-center text-[16px] text-muted">Reading the company&rsquo;s public pages…</p>}
                  </div>
                </div>

                <div className="ld-view" data-show={view === 1 || undefined} inert={view !== 1}>
                  <div className="flex min-h-0 flex-1 flex-col gap-3 rounded-2xl bg-sheet p-4 sm:p-6 lg:flex-row lg:gap-7">
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                      <div className="flex items-center gap-3">
                        <CompanyMark name="Meta" className="size-11 rounded-xl" />
                        <div className="min-w-0">
                          <p className="truncate text-[16px] font-medium leading-snug sm:text-[18px]">Frontend fresher, 2026 batch</p>
                          <p className="text-[14.5px] leading-snug text-muted">To {to}</p>
                        </div>
                      </div>
                      <textarea ref={email} data-t="email" aria-label="Email" value={body} onChange={(e) => setBody(e.target.value)} readOnly={sent} spellCheck={false} className="mt-4 min-h-0 flex-1 resize-none bg-transparent text-[16px] leading-[1.6] text-ink-soft outline-none" />
                    </div>

                    <div className="flex shrink-0 flex-col gap-3 lg:w-[232px]">
                      <div className="flex items-center gap-3 lg:min-h-0 lg:flex-1 lg:flex-col lg:items-stretch">
                        {attached ? (
                          <ResumePage className="ld-in ld-resume" />
                        ) : (
                          <button type="button" data-t="attach" disabled={sent} onClick={() => setAttached(true)} className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong text-[15px] font-medium text-muted transition-colors enabled:hover:border-brand enabled:hover:text-brand lg:flex-col">
                            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m20 11.5-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8" /></svg>
                            {sent ? "No resume" : "Attach resume"}
                          </button>
                        )}
                        <p role="status" className={cx("flex min-w-0 items-center justify-between gap-2 text-[14.5px] text-muted lg:h-6 lg:flex-none", attached || sent ? "flex-1" : "max-lg:hidden")}>
                          {sent ? (
                            <>Only a demo <button type="button" onClick={() => setView(2)} className="font-medium text-brand hover:underline">See the board</button></>
                          ) : attached ? (
                            <><span className="truncate font-medium text-ink">Aarav_resume.pdf</span> <button type="button" onClick={() => setAttached(false)} className="hover:text-ink hover:underline">Remove</button></>
                          ) : null}
                        </p>
                      </div>
                      <button type="button" data-t="send" disabled={sent} onClick={send} className={cx(primary, "w-full", sent && "ld-sent")}>{sent ? "Sent" : "Send from Gmail"}</button>
                    </div>
                  </div>
                </div>

                <div className="ld-view" data-show={view === 2 || undefined} inert={view !== 2}>
                  <MiniBoard roomy cols={cols} onMove={(name, i) => setCols((c) => moveCard(c, name, i))} className="min-h-0 flex-1 sm:gap-2.5" />
                </div>
              </div>
            </div>

            <div ref={cursor} aria-hidden className="ld-cursor" data-hide={!running || undefined}>
              <svg key={step} viewBox="0 0 24 24" width="26" height="26" className={CLICKS.includes(CUES[step].act) ? "ld-tap" : undefined} style={{ animationDelay: `${CUES[step].wait - 190}ms` }}><path d="M4 2.5 20 11l-7 2.2L9.6 20z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
            </div>
          </div>
    </div>
  );
}
