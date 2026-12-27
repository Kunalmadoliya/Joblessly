"use client";

import Link from "next/link";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { Logo, cx } from "@/components/ui";
import { CompanyMark, MiniBoard, moveCard } from "./mini-board";

const VIEWS = ["Find contacts", "Send email", "Track companies"];
const COMPANY = "facebook.com";
const KNOWN = /^(https?:\/\/)?(www\.)?(meta|facebook)(\.com)?\/?$/i;
const GUESSED = "jobs@meta.com";
const CONTACTS = [
  { value: "press@meta.com", tag: "Official" },
  { value: "metacareers.com", tag: "Careers page", href: "https://www.metacareers.com" },
  { value: GUESSED, tag: "Guessed" },
];
const BODY = "Hi team,\n\nI built a live shipment tracker in React for my final year project. Could I show it to you this week?\n\nAarav";
const START = [["Swiggy", "TCS", "Meta"], ["Flipkart"], ["Razorpay"], ["Zoho"]];
const ICONS = [
  "M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z",
  "M3.5 6h17v12.5h-17zM4 7l8 6.5L20 7",
  "M4 4h4.5v16H4zM10 4h4.5v11H10zM16 4h4.5v7H16z",
];

const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribeReduce = (cb: () => void) => {
  const m = matchMedia(REDUCE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

const btn = "inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-[9px] px-3.5 text-[13px] font-medium transition-[background-color,transform] duration-150 active:scale-[0.97] sm:h-[34px]";
const primary = cx(btn, "bg-brand text-on-brand hover:bg-brand-soft");
const outline = cx(btn, "shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-paper");

/* What the demo points at, and how long it stays there before acting. */
const CUES = [
  { at: "write", wait: 1700 },
  { at: "send", wait: 1800 },
  { at: "send", wait: 1200 },
  { at: "Meta", wait: 1000 },
  { at: "col3", wait: 1900 },
  { at: "field", wait: 600 },
  ...[...COMPANY].map(() => ({ at: "field", wait: 60 })),
  { at: "find", wait: 700 },
];

type Lookup = "idle" | "busy" | "found" | "unknown";

/** The product in miniature. It plays itself through once, and is the visitor's the moment they touch it. */
export function HeroDemo() {
  const [view, setView] = useState(0);
  const [query, setQuery] = useState(COMPANY);
  // Opens on the finished contact list, so the first paint already shows the product.
  const [lookup, setLookup] = useState<Lookup>("found");
  const [to, setTo] = useState(GUESSED);
  const [body, setBody] = useState(BODY);
  const [sent, setSent] = useState(false);
  const [cols, setCols] = useState(START);

  const [step, setStep] = useState(0);
  const [mine, setMine] = useState(false);
  const [hover, setHover] = useState(false);
  const [visible, setVisible] = useState(false);
  const still = useSyncExternalStore(subscribeReduce, () => matchMedia(REDUCE).matches, () => true);
  const screen = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const lookupTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const find = (q: string) => {
    if (!q.trim()) return field.current?.focus();
    setLookup("busy");
    clearTimeout(lookupTimer.current);
    lookupTimer.current = setTimeout(() => setLookup(KNOWN.test(q.trim()) ? "found" : "unknown"), 650);
  };
  const write = (address: string) => {
    setTo(address);
    setBody(BODY);
    setSent(false);
    setView(1);
  };
  const send = () => {
    setSent(true);
    setCols((c) => moveCard(c, "Meta", 2)); // like the app: an emailed company waits for its reply
  };

  const cue = CUES[step];
  const running = visible && !mine && !hover && !still && cue !== undefined;
  const perform = useEffectEvent((i: number) => {
    if (i === 0) write(GUESSED);
    else if (i === 1) send();
    else if (i === 2) setView(2);
    else if (i === 3) setCols((c) => moveCard(c, "Meta", 3));
    else if (i === 4) {
      setQuery("");
      setLookup("idle");
      setView(0);
    } else if (i === CUES.length - 1) find(COMPANY);
    else setQuery(COMPANY.slice(0, i - 5));
    setStep(i + 1);
  });

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.5 });
    if (screen.current) io.observe(screen.current);
    return () => {
      io.disconnect();
      clearTimeout(lookupTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const { at, wait } = CUES[step];
    const box = screen.current?.getBoundingClientRect();
    const target = [...(screen.current?.querySelectorAll(`[data-t="${at}"]`) ?? [])].find((el) => !el.closest("[inert]"))?.getBoundingClientRect();
    if (box && target && cursor.current) {
      cursor.current.style.transform = `translate(${target.left - box.left + target.width * 0.62}px, ${target.top - box.top + Math.min(target.height * 0.6, 60)}px)`;
    }
    const t = setTimeout(() => perform(step), wait);
    return () => clearTimeout(t);
  }, [running, step]);

  const take = () => setMine(true);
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
    <div id="how" className="scroll-mt-24">
      <div role="group" aria-label="Choose what the demo shows" className="mx-auto mb-6 flex w-max gap-1 rounded-xl bg-line/60 p-1">
        {VIEWS.map((label, i) => (
          <button key={label} type="button" aria-pressed={i === view} onClick={() => show(i)} className={cx("h-9 rounded-[9px] px-2.5 text-[12.5px] font-medium transition-[background-color,color,box-shadow] duration-150 sm:px-4 sm:text-[13.5px]", i === view ? "bg-sheet text-ink shadow-[0_1px_3px_rgb(16_32_52/0.12)]" : "text-muted hover:text-ink")}>
            {label}
          </button>
        ))}
      </div>

      <div className="ld-laptop">
        <div className="ld-lid">
          <div
            ref={screen}
            role="region"
            aria-label="Joblessly demo"
            className="ld-screen"
            onPointerDownCapture={take}
            onKeyDownCapture={take}
            onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
            onPointerLeave={() => setHover(false)}
          >
            <div aria-hidden className="flex items-center gap-[7px] px-3.5">
              <i className="size-2.5 rounded-full bg-[#ff5f57]" />
              <i className="size-2.5 rounded-full bg-[#febc2e]" />
              <i className="size-2.5 rounded-full bg-[#28c840]" />
            </div>
            <div className="flex min-h-0">
              <div aria-hidden className="hidden w-[62px] shrink-0 flex-col items-center gap-2 pt-1.5 text-muted sm:flex">
                <Logo className="mb-2 w-6" />
                {[0, 2, 1].map((i) => (
                  <span key={i} className={cx("grid size-9 place-items-center rounded-[10px] transition-colors duration-200", i === view && "bg-brand-tint text-brand")}>
                    <svg viewBox="0 0 24 24" className="size-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={ICONS[i]} /></svg>
                  </span>
                ))}
              </div>

              <div className="relative min-w-0 flex-1 overflow-hidden bg-paper sm:rounded-tl-2xl">
                <div className="ld-view" data-show={view === 0 || undefined} inert={view !== 0}>
                  <form
                    className="flex h-[50px] shrink-0 items-center gap-2 rounded-[13px] bg-sheet pl-4 pr-2 focus-within:shadow-[inset_0_0_0_1.5px_var(--color-brand)]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      find(query);
                    }}
                  >
                    <input ref={field} data-t="field" aria-label="Company or website" placeholder="Company or website" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" autoCapitalize="none" spellCheck={false} className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted sm:text-[14.5px]" />
                    <button data-t="find" className={primary}>{lookup === "busy" ? "Finding…" : "Find contacts"}</button>
                  </form>

                  <div role="status" className="mt-4">
                    {lookup === "found" && (
                      <>
                        <div className="ld-in mb-3 flex items-center gap-3">
                          <CompanyMark name="Meta" className="size-9 rounded-[10px] text-[14px]" />
                          <div>
                            <p className="text-[15px] font-medium leading-snug">Meta</p>
                            <p className="text-[12.5px] leading-snug text-muted">facebook.com</p>
                          </div>
                          <span className="ml-auto text-[12px] font-medium text-muted">{CONTACTS.length} found</span>
                        </div>
                        <ul className="grid gap-2">
                          {CONTACTS.map((c, i) => (
                            <li key={c.value} className="ld-in flex min-h-[54px] items-center gap-3 rounded-xl bg-sheet py-2 pl-4 pr-2.5" style={{ animationDelay: `${60 + i * 70}ms` }}>
                              <span className="flex min-w-0 flex-1 flex-col items-start gap-x-3 sm:flex-row sm:items-center">
                                <span className="text-[13.5px] font-medium">{c.value}</span>
                                <span className={cx("text-[11.5px] font-medium sm:rounded-md sm:px-2 sm:py-0.5", c.tag === "Guessed" ? "text-muted sm:bg-paper" : "text-brand sm:bg-brand-tint")}>{c.tag}</span>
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
                        <p className="text-[15px] font-medium">This demo only knows Meta</p>
                        <p className="mx-auto mt-1 max-w-[36ch] text-[13px] text-muted">Create a free account to look up any company.</p>
                        <Link href="/sign-up" className={cx(primary, "mt-4")}>Search it for free</Link>
                      </div>
                    )}
                    {lookup === "busy" && <p className="py-14 text-center text-[13px] text-muted">Reading the company&rsquo;s public pages…</p>}
                  </div>
                </div>

                <div className="ld-view" data-show={view === 1 || undefined} inert={view !== 1}>
                  <div className="flex min-h-0 flex-1 flex-col rounded-2xl bg-sheet p-4 sm:p-6">
                    <div className="flex items-center gap-3">
                      <CompanyMark name="Meta" className="size-9 rounded-[10px] text-[14px]" />
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium leading-snug">Frontend fresher, 2026 batch</p>
                        <p className="text-[12.5px] leading-snug text-muted">To {to}</p>
                      </div>
                    </div>
                    <textarea aria-label="Email" value={body} onChange={(e) => setBody(e.target.value)} readOnly={sent} spellCheck={false} className="mt-4 min-h-0 flex-1 resize-none bg-transparent text-[16px] leading-[1.7] text-ink-soft outline-none sm:text-[14px]" />
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-3">
                      <button type="button" data-t="send" disabled={sent} onClick={send} className={cx(primary, sent && "!bg-good !text-white")}>{sent ? "Sent" : "Send from Gmail"}</button>
                      <p role="status" className="text-[12.5px] text-muted">
                        {sent ? (
                          <>Just a demo, nothing was sent. <button type="button" onClick={() => setView(2)} className="font-medium text-brand hover:underline">See the board</button></>
                        ) : (
                          "Aarav_resume.pdf attached"
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="ld-view" data-show={view === 2 || undefined} inert={view !== 2}>
                  <MiniBoard roomy cols={cols} onMove={(name, i) => setCols((c) => moveCard(c, name, i))} className="min-h-0 flex-1 sm:gap-2.5" />
                </div>
              </div>
            </div>

            <div ref={cursor} aria-hidden className="ld-cursor" data-hide={!running || undefined}>
              <svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 2.5 20 11l-7 2.2L9.6 20z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" /></svg>
            </div>
          </div>
        </div>
        <div aria-hidden className="ld-base" />
      </div>
    </div>
  );
}
