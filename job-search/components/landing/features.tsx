"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { cx } from "@/components/ui";
import { CompanyMark, MiniBoard, moveCard } from "./mini-board";
import { useAutoplay } from "./use-autoplay";

const small = "inline-flex h-10 items-center justify-center rounded-[11px] px-4 text-[15px] font-medium transition-[background-color,transform,box-shadow] duration-150 active:scale-[0.97]";

type Turn = { playing: boolean; round: number; onDone: () => void };

/** Plays one card's turn. `beat` does step `i` and says how long to hold it, or null once the turn is over. */
function useTurn({ playing, round, onDone }: Turn, beat: (i: number) => number | null) {
  const act = useEffectEvent(beat);
  const done = useEffectEvent(onDone);
  useEffect(() => {
    if (!playing) return;
    let t: ReturnType<typeof setTimeout>;
    const next = (i: number) => {
      const hold = act(i);
      if (hold === null) done();
      else t = setTimeout(() => next(i + 1), hold);
    };
    // The border arrives first, then the card moves.
    t = setTimeout(() => next(0), 450);
    return () => clearTimeout(t);
  }, [playing, round]);
}

const DRAFTS = [
  "Hi team, my name is Aarav. I’m a 2026 graduate looking for a frontend role. My resume is attached.",
  "Hello, I’m Aarav, a React developer from the 2026 batch. Is your team hiring freshers this month?",
  "Hi, I’m Aarav and I build web apps in React. Could we have a short call about frontend roles?",
];

function Drafts(turn: Turn) {
  const [n, setN] = useState(0);
  const [text, setText] = useState(DRAFTS[0]);
  const [sent, setSent] = useState(false);
  const typing = text.length < DRAFTS[n].length;
  useTurn(turn, (i) => {
    if (i === 0) {
      setN((n + 1) % DRAFTS.length);
      setText("");
      setSent(false);
      return 350;
    }
    if (typing) {
      const to = text.length + 3;
      setText(DRAFTS[n].slice(0, to));
      return to < DRAFTS[n].length ? 40 : 1000;
    }
    if (sent) return null;
    setSent(true);
    return 1300;
  });
  const rewrite = () => {
    const next = (n + 1) % DRAFTS.length;
    setN(next);
    setText(DRAFTS[next]);
    setSent(false);
  };
  // Touching the card mid-sentence finishes the sentence.
  const take = () => turn.playing && typing && setText(DRAFTS[n]);
  return (
    <div onPointerDownCapture={take} onKeyDownCapture={take} className="rounded-2xl bg-paper p-4 sm:p-5">
      <p className="text-[14.5px] text-muted">To jobs@meta.com</p>
      <p className="mt-0.5 text-[17px] font-medium">Frontend fresher, 2026 batch</p>
      <textarea aria-label="Draft email" value={text} readOnly={sent} onChange={(e) => setText(e.target.value)} spellCheck={false} className="mt-2 block h-[108px] w-full resize-none bg-transparent text-[16px] leading-[1.6] text-ink-soft outline-none sm:h-[82px]" />
      <div className="mt-4 flex items-center gap-2">
        <button type="button" disabled={sent} onClick={() => setSent(true)} className={cx(small, sent ? "ld-sent" : "bg-brand text-on-brand hover:bg-brand-soft")}>{sent ? "Sent" : "Send"}</button>
        <button type="button" onClick={rewrite} className={cx(small, "border border-line bg-sheet hover:border-line-strong")}>Rewrite</button>
        <span className="ml-auto min-w-0 truncate text-[14px] font-medium text-muted">{sent ? "Only a demo" : "resume.pdf"}</span>
      </div>
    </div>
  );
}

const REPLIES = [
  { from: "PhonePe", subject: "Technical round", tag: "Interview", text: "Can you join a call on Thursday?" },
  { from: "Razorpay", subject: "Coding test", tag: "Assessment", text: "Please finish the test within 3 days." },
  { from: "Accenture", subject: "We got your CV", tag: "Received", text: "Thank you. We will review it soon." },
];

/** One reply is always open, so the card never changes height. */
function Replies(turn: Turn) {
  const [open, setOpen] = useState(0);
  useTurn(turn, (i) => {
    if (i === REPLIES.length) return null;
    setOpen(i);
    return 1500;
  });
  return (
    <div className="grid grid-cols-1 gap-2">
      {REPLIES.map((r, i) => (
        <button key={r.from} type="button" aria-expanded={open === i} onClick={() => setOpen(i)} className="block w-full rounded-2xl bg-paper px-3.5 py-3 text-left">
          <span className="flex items-center gap-3">
            <CompanyMark name={r.from} />
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block text-[16px] font-medium">{r.from}</span>
              <span className="block truncate text-[14.5px] text-muted">{r.subject}</span>
            </span>
            <span className={cx("rounded-lg px-2.5 py-1 text-[13.5px] font-medium", r.tag === "Received" ? "bg-sheet text-muted" : "bg-brand-tint text-brand-soft")}>{r.tag}</span>
          </span>
          <span className="ld-fold" data-open={open === i || undefined}>
            <span className="overflow-hidden text-[15px] text-ink-soft">
              <span className="block h-[34px] truncate pt-2 sm:pl-12">{r.text}</span>
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

// The same choices the app offers after a missed call.
const TIMES = [
  ["In 15 min", "in 15 minutes"],
  ["In 1 hour", "in 1 hour"],
  ["In 3 hours", "in 3 hours"],
  ["Tomorrow 10 am", "tomorrow at 10 am"],
];

function Remind(turn: Turn) {
  const [pick, setPick] = useState<number | null>(3);
  useTurn(turn, (i) => {
    if (i === 3) return null;
    setPick([null, 1, 3][i]);
    return i === 0 ? 900 : 1500;
  });
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center gap-3 rounded-2xl bg-paper px-3.5 py-3 text-[16px]">
        <CompanyMark name="Swiggy" />
        <span className="font-medium">Swiggy</span>
        <span className="ml-auto text-[14.5px] text-muted">No answer</span>
      </div>
      <div className="mt-2 grid flex-1 auto-rows-fr grid-cols-2 gap-2">
        {TIMES.map(([t], i) => (
          <button key={t} type="button" aria-pressed={pick === i} onClick={() => setPick(pick === i ? null : i)} className={cx(small, "!h-auto min-h-11 whitespace-nowrap !px-1 lg:max-xl:text-[13.5px]", pick === i ? "bg-brand-tint text-brand-soft shadow-[inset_0_0_0_1.5px_var(--color-brand)]" : "shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-paper")}>
            {t}
          </button>
        ))}
      </div>
      <p key={pick} className="ld-in mt-3 text-[15px] text-muted">{pick === null ? "No reminder set" : `Reminder ${TIMES[pick][1]}`}</p>
    </div>
  );
}

const START = [["TCS", "Swiggy"], ["Airtel"], ["Razorpay", "Meta"], ["PhonePe"]];
const MOVES: [string, number][] = [["TCS", 1], ["Razorpay", 3], ["Airtel", 2], ["Swiggy", 1]];

function Board(turn: Turn) {
  const [cols, setCols] = useState(START);
  const [fresh, setFresh] = useState(0);
  useTurn(turn, (i) => {
    if (i > MOVES.length) return null;
    if (i === 0) {
      if (cols === START) return 200;
      setCols(START);
      setFresh(fresh + 1);
      return 700;
    }
    setCols(moveCard(cols, ...MOVES[i - 1]));
    return i === MOVES.length ? 1500 : 1100;
  });
  return <MiniBoard key={fresh} className={fresh > 0 ? "ld-in" : undefined} cols={cols} onMove={(name, to) => setCols((c) => moveCard(c, name, to))} />;
}

// "Sorts every reply" shows only while the app can read Gmail.
const CARDS = [
  { title: "Drafts from your resume", sub: "Edit it, then send from your Gmail.", span: "lg:col-span-3", Demo: Drafts },
  ...(INBOX_ACCESS ? [{ title: "Sorts every reply", sub: "Interviews first, noise out of the way.", span: "lg:col-span-3", Demo: Replies }] : []),
  { title: "Reminds you to call back", sub: "Didn’t pick up? Pick a time.", span: INBOX_ACCESS ? "lg:col-span-2" : "lg:col-span-3", Demo: Remind },
  { title: "Keeps every company in place", sub: "Drag a card when something changes.", span: INBOX_ACCESS ? "lg:col-span-4" : "lg:col-span-6", Demo: Board },
];

/** The cards take turns: one plays, marked by its border, and hands over to the next one on screen. */
export function Features() {
  const grid = useRef<HTMLDivElement>(null);
  const [turn, setTurn] = useState(0);
  const [round, setRound] = useState(0);
  const [seen, setSeen] = useState<boolean[]>([]);
  const auto = useAutoplay(grid, 0.05, () => undefined);

  useEffect(() => {
    const cards = [...(grid.current?.children ?? [])];
    const io = new IntersectionObserver(
      (entries) =>
        setSeen((s) => {
          const next = cards.map((_, i) => s[i] ?? false);
          for (const e of entries) next[cards.indexOf(e.target)] = e.isIntersecting;
          return next;
        }),
      { threshold: 0.6 },
    );
    cards.forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, []);

  // Skip cards that are off screen, so a phone never waits on one it can't see.
  const onScreen = CARDS.map((_, i) => (turn + i) % CARDS.length).find((i) => seen[i]);
  const active = auto.mine ? turn : auto.running ? onScreen : undefined;

  return (
    <div ref={grid} className="mt-12 grid grid-cols-1 gap-4 lg:grid-cols-6">
      {CARDS.map(({ title, sub, span, Demo }, i) => {
        const take = () => {
          auto.take();
          setTurn(i);
        };
        return (
          <article key={title} data-active={active === i || undefined} onPointerDownCapture={take} onKeyDownCapture={take} className={cx("ld-turn flex min-w-0 flex-col rounded-[22px] border border-line bg-sheet p-5 sm:p-7", span)}>
            <h3 className="text-[20px] font-semibold tracking-[-0.015em]">{title}</h3>
            <p className="mt-1 text-[16px] text-muted">{sub}</p>
            <div className="flex flex-1 flex-col justify-end pt-7">
              <Demo
                playing={auto.running && active === i}
                round={round}
                onDone={() => {
                  setTurn((i + 1) % CARDS.length);
                  setRound((r) => r + 1);
                }}
              />
            </div>
          </article>
        );
      })}
    </div>
  );
}
