"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { Logo, cx } from "@/components/ui";

/* A scripted miniature of the app. Each step holds for `ms`; what is on screen is derived from the step alone. */
const STEPS = [
  { ch: 0, ms: 350, at: "rest" },
  { ch: 0, ms: 850, at: "field" }, // the company name is typed
  { ch: 0, ms: 600, at: "find" }, // Find contacts is pressed
  { ch: 0, ms: 1500, at: "find" }, // contacts arrive
  { ch: 1, ms: 650, at: "write" }, // Write email is pressed
  { ch: 1, ms: 1450, at: "write" }, // the draft is written
  { ch: 1, ms: 600, at: "send" }, // Send is pressed
  { ch: 1, ms: 800, at: "send" }, // sent
  { ch: 2, ms: 1000, at: "card" }, // the board; an interview is noted on the card
  { ch: 2, ms: 350, at: "card" }, // the card is picked up
  { ch: 2, ms: 750, at: "drop" }, // carried to Selected
  { ch: 2, ms: 1300, at: "drop" }, // dropped
] as const;
const CHAPTERS = [
  { label: "Find contacts", first: 0, poster: 3 },
  { label: "Send email", first: 4, poster: 5 },
  { label: "Track companies", first: 8, poster: 11 },
];
const RESULTS = 3;

const NAME = "Kestrel Logistics";
const DRAFT = "Hi Priya, I saw Kestrel moves freight across India. My final-year project is a live shipment tracker. Could I show it to you this week?";
const CONTACTS = [
  { v: "careers@kestrel-logistics.in", tag: "Official" },
  { v: "priya.n@kestrel-logistics.in", tag: "Official" },
  { v: "hr@kestrel-logistics.in", tag: "Guessed" },
];
const RECENT = [
  ["M", "Monsoon Retail", "#7a5af8"],
  ["T", "Tamarind Labs", "#e8710a"],
  ["B", "Bluepeak Foods", "#0f9f6e"],
] as const;

const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribeReduce = (cb: () => void) => {
  const m = matchMedia(REDUCE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const delay = (ms: number) => ({ animationDelay: `${ms}ms` }) as CSSProperties;

export function HeroDemo() {
  // Opens on the finished contact list, so the first paint already shows the product.
  const [{ step, entry }, go] = useState({ step: RESULTS, entry: RESULTS });
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const still = useSyncExternalStore(subscribeReduce, () => matchMedia(REDUCE).matches, () => true);
  const root = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);

  const chapter = STEPS[step].ch;
  const running = visible && !paused && !still;

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    if (root.current) io.observe(root.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    const t = setTimeout(
      () =>
        go((s) => {
          const next = (s.step + 1) % STEPS.length;
          return { step: next, entry: STEPS[next].ch === STEPS[s.step].ch ? s.entry : next };
        }),
      STEPS[step].ms,
    );
    return () => clearTimeout(t);
  }, [running, step]);

  // Layout offsets, not getBoundingClientRect: they ignore the window's tilt and anything mid-slide.
  useEffect(() => {
    const place = () => {
      const box = stage.current;
      const target = box?.querySelector<HTMLElement>(`[data-t="${STEPS[step].at}"]`);
      if (!box || !target || !cursor.current) return;
      let x = target.offsetWidth * 0.8;
      let y = target.offsetHeight * 0.68;
      for (let el: HTMLElement | null = target; el && el !== box; el = el.offsetParent as HTMLElement | null) {
        x += el.offsetLeft;
        y += el.offsetTop;
      }
      cursor.current.style.transform = `translate(${x}px, ${y}px)`;
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [step]);

  const pick = (i: number) => {
    const to = still ? CHAPTERS[i].poster : CHAPTERS[i].first;
    go({ step: to, entry: to });
  };
  const chapterMs = STEPS.reduce((sum, s, i) => (s.ch === chapter && i >= entry ? sum + s.ms : sum), 0);

  const board = step >= 8;
  const found = step >= RESULTS;
  const composing = step >= 5 && step < 8;

  return (
    <div ref={root} className="mx-auto max-w-[1120px]">
      <div className="mb-10 flex items-center justify-center sm:gap-3">
        <div role="group" aria-label="Choose what the demo shows" className="flex gap-0.5 sm:gap-3">
          {CHAPTERS.map((c, i) => (
            <button key={c.label} aria-pressed={i === chapter} onClick={() => pick(i)} className="ld-tab" data-on={i === chapter || undefined}>
              {c.label}
              <span aria-hidden className="ld-tab-track">
                {i === chapter && !still && (
                  <span key={`${chapter}-${entry}`} className="ld-tab-bar" style={{ animationDuration: `${chapterMs}ms`, animationPlayState: running ? "running" : "paused" }} />
                )}
              </span>
            </button>
          ))}
        </div>
        {!still && (
          <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play the demo" : "Pause the demo"} className="grid size-9 shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-sheet hover:text-ink">
            <svg viewBox="0 0 16 16" className="size-3.5" fill="currentColor" aria-hidden>
              {paused ? <path d="M4 2.5v11l9-5.5z" /> : <path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" />}
            </svg>
          </button>
        )}
      </div>

      <p className="sr-only">Demo: type a company name, get its published HR emails and phone number, send an email from your Gmail, then move the company to Selected on your board.</p>

      <div className="ld-frame" aria-hidden>
        <div className="ld-window">
          <div className="ld-bar">
            <i style={{ background: "#ff5f57" }} />
            <i style={{ background: "#febc2e" }} />
            <i style={{ background: "#28c840" }} />
          </div>

          <div ref={stage} className="ld-stage">
            <aside className="ld-side">
              <Logo className="ld-side-logo" />
              {["M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z", "M4 4h5v16H4zM15 4h5v10h-5z", "M3 6h18v12H3zM3 7l9 7 9-7", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3"].map((d, i) => (
                <span key={d} className="ld-side-item" data-on={(board ? i === 1 : i === 0) || undefined}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
                </span>
              ))}
            </aside>

            <div className="ld-main">
              {/* Search and contacts */}
              <div className="ld-view" data-show={!board || undefined}>
                <div className="ld-search">
                  <span className="ld-search-text" data-t="field">
                    {step === 0 ? (
                      <span className="ld-faint">Type a company</span>
                    ) : step === 1 ? (
                      <>
                        {[...NAME].map((c, i) => (
                          <span key={i} className="ld-char" style={delay(i * 42)}>{c}</span>
                        ))}
                        <b className="ld-caret" />
                      </>
                    ) : (
                      NAME
                    )}
                  </span>
                  <span className="ld-btn" data-t="find" data-press={step === 2 || undefined}>Find contacts</span>
                </div>

                <div className="ld-swap">
                  <div className="ld-list" data-show={!found || undefined}>
                    {RECENT.map(([k, name, color]) => (
                      <div key={name} className="ld-row">
                        <span className="ld-avatar" style={{ background: color }}>{k}</span>
                        <span className="ld-strong">{name}</span>
                        <span className="ld-ghost ld-end">Open</span>
                      </div>
                    ))}
                  </div>

                  <div className="ld-list" data-show={found || undefined}>
                    <div className="ld-company">
                      <span className="ld-avatar" style={{ background: "var(--color-brand)", color: "var(--color-on-brand)" }}>K</span>
                      <span className="ld-title">{NAME}</span>
                    </div>
                    {CONTACTS.map((c, i) => (
                      <div key={c.v} className={cx("ld-row", found && "ld-in")} style={delay(80 + i * 90)}>
                        <span className="ld-strong ld-clip">{c.v}</span>
                        <span className="ld-tag" data-kind={c.tag}>{c.tag}</span>
                        <span className="ld-ghost ld-end" data-t={i === 1 ? "write" : undefined} data-press={(i === 1 && step === 4) || undefined}>Write email</span>
                      </div>
                    ))}
                    <div className={cx("ld-row", found && "ld-in")} style={delay(350)}>
                      <span className="ld-strong">Office number</span>
                      <span className="ld-tag" data-kind="Official">Official</span>
                      <span className="ld-ghost ld-end">Call</span>
                    </div>
                  </div>
                </div>

                <div className="ld-composer" data-show={composing || undefined}>
                  <span className="ld-muted">To priya.n@kestrel-logistics.in</span>
                  <span className="ld-title">Fresher who built a shipment tracker</span>
                  <p className="ld-draft">
                    {DRAFT.split(" ").map((w, i) => (
                      <span key={i} className={composing ? "ld-word" : undefined} style={delay(220 + i * 38)}>{w} </span>
                    ))}
                  </p>
                  <span className="ld-btn ld-send" data-t="send" data-press={step === 6 || undefined} data-sent={step === 7 || undefined}>
                    <span data-show={step < 7 || undefined}>Send from Gmail</span>
                    <span data-show={step >= 7 || undefined}>Sent ✓</span>
                  </span>
                </div>
              </div>

              {/* Board */}
              <div className="ld-view" data-show={board || undefined}>
                <div className="ld-board">
                  {[
                    ["To call", "#2f80ed", ["Tamarind Labs", "Bluepeak Foods", "Oakline Retail", "Sundar Textiles"]],
                    ["Called", "#7a5af8", ["Monsoon Retail", "Harbour Freight", "Veda Health"]],
                    ["Awaiting", "#f2b01e", ["Northline"]],
                    ["Selected", "#22a565", ["Pinegrove Media"]],
                  ].map(([title, color, cards]) => (
                    <div key={title as string} className="ld-col">
                      <span className="ld-col-title"><i style={{ background: color as string }} />{title as string}</span>
                      {title === "Selected" && <span className="ld-card ld-slot" data-t="drop" />}
                      {(cards as string[]).map((c) => (
                        <span key={c} className="ld-card">{c}</span>
                      ))}
                      {title === "Awaiting" && (
                        <span className="ld-card ld-hero-card" data-t="card" data-held={(step === 9 || step === 10) || undefined} data-moved={step >= 10 || undefined}>
                          Kestrel Logistics
                          <em data-show={step >= 8 || undefined}>Interview Thursday</em>
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <span data-t="rest" className="ld-rest" />
            <div ref={cursor} className="ld-cursor" data-hide={still || undefined} data-drag={step === 10 || undefined}>
              <svg viewBox="0 0 24 24" key={step} className={[2, 4, 6, 9].includes(step) ? "ld-tap" : undefined}>
                <path d="M4 2.5 20 11l-7 2.2L9.6 20z" fill="#111" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
