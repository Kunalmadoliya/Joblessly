"use client";

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { cx } from "@/components/ui";
import { CompanyMark, MiniBoard, moveCard } from "./mini-board";
import { useAutoplay } from "./use-autoplay";

const small = "inline-flex h-10 items-center justify-center rounded-[11px] px-4 text-[15px] font-medium transition-[background-color,transform,box-shadow] duration-150 active:scale-[0.97]";

/** Runs `next` after `wait` for as long as the card is playing. A new `key` starts the next beat. */
function useBeat(running: boolean, key: string | number, wait: number, next: () => void) {
  const go = useEffectEvent(next);
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => go(), wait);
    return () => clearTimeout(t);
  }, [running, key, wait]);
}

function Card({ title, sub, className, children }: { title: string; sub: string; className?: string; children: ReactNode }) {
  return (
    <article className={cx("reveal flex min-w-0 flex-col rounded-[22px] border border-line bg-sheet p-5 sm:p-7", className)}>
      <h3 className="text-[20px] font-semibold tracking-[-0.015em]">{title}</h3>
      <p className="mt-1 text-[16px] text-muted">{sub}</p>
      <div className="mt-auto pt-7">{children}</div>
    </article>
  );
}

const DRAFTS = [
  "Hi team, I built a live shipment tracker in React for my final year. Could I show it to you this week?",
  "Hi, I'm a 2026 graduate who ships React apps. My shipment tracker is live. Do you have ten minutes to see it?",
  "Hello, I'm looking for a frontend role. I built and run a live shipment tracker. May I send you the link?",
];

function Drafts() {
  const box = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  const [text, setText] = useState(DRAFTS[0]);
  const [sent, setSent] = useState(false);
  const auto = useAutoplay(box, () => {
    setText("");
    setSent(false);
  });
  const typing = text.length < DRAFTS[n].length;
  useBeat(auto.running, `${n}-${text.length}-${sent}`, typing ? 45 : sent ? 1500 : 1700, () => {
    if (typing) return setText(DRAFTS[n].slice(0, text.length + 3));
    if (!sent) return setSent(true);
    setN((n + 1) % DRAFTS.length);
    setText("");
    setSent(false);
  });
  const rewrite = () => {
    const next = (n + 1) % DRAFTS.length;
    setN(next);
    setText(DRAFTS[next]);
    setSent(false);
  };
  const take = () => {
    if (auto.running && typing) setText(DRAFTS[n]);
    auto.take();
  };
  return (
    <div ref={box} onPointerDownCapture={take} onKeyDownCapture={take} className="rounded-2xl bg-paper p-4 sm:p-5">
      <p className="text-[14.5px] text-muted">To jobs@meta.com</p>
      <p className="mt-0.5 text-[17px] font-medium">Frontend fresher, 2026 batch</p>
      <textarea aria-label="Draft email" value={text} readOnly={sent} onChange={(e) => setText(e.target.value)} spellCheck={false} className="mt-2 block h-[108px] w-full resize-none bg-transparent text-[16px] leading-[1.6] text-ink-soft outline-none sm:h-[82px]" />
      <div className="mt-4 flex items-center gap-2">
        <button type="button" disabled={sent} onClick={() => setSent(true)} className={cx(small, sent ? "bg-good text-white" : "bg-brand text-on-brand hover:bg-brand-soft")}>{sent ? "Sent" : "Send"}</button>
        <button type="button" onClick={rewrite} className={cx(small, "border border-line bg-sheet hover:border-line-strong")}>Rewrite</button>
        <span className="ml-auto min-w-0 truncate text-[14px] font-medium text-muted">{sent ? "Only a demo" : "resume.pdf"}</span>
      </div>
    </div>
  );
}

const REPLIES = [
  { from: "Zoho", subject: "Technical round", tag: "Interview", text: "Can you join a call on Thursday?" },
  { from: "Razorpay", subject: "Coding test", tag: "Assessment", text: "Please finish the test within 3 days." },
  { from: "Infosys", subject: "We got your CV", tag: "Received", text: "Thank you. We will review it soon." },
];

/** One reply is always open, so the card never changes height. */
function Replies() {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(0);
  const auto = useAutoplay(box, () => setOpen(0));
  useBeat(auto.running, open, 2200, () => setOpen((open + 1) % REPLIES.length));
  return (
    <div ref={box} onPointerDownCapture={auto.take} onKeyDownCapture={auto.take} className="grid grid-cols-1 gap-2">
      {REPLIES.map((r, i) => (
        <button key={r.from} type="button" aria-expanded={open === i} onClick={() => setOpen(i)} className="block w-full rounded-2xl bg-paper px-3.5 py-3 text-left">
          <span className="flex items-center gap-3">
            <CompanyMark name={r.from} />
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block text-[16px] font-medium">{r.from}</span>
              <span className="block truncate text-[14.5px] text-muted">{r.subject}</span>
            </span>
            <span className={cx("rounded-lg px-2.5 py-1 text-[13.5px] font-medium", r.tag === "Received" ? "bg-sheet text-muted" : "bg-brand-tint text-brand")}>{r.tag}</span>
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

const TIMES = ["In 1 hour", "Tomorrow 11 am"];

function Remind() {
  const box = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<number | null>(1);
  const auto = useAutoplay(box, () => setPick(1));
  useBeat(auto.running, String(pick), 2400, () => setPick(pick === 1 ? 0 : 1));
  return (
    <div ref={box} onPointerDownCapture={auto.take} onKeyDownCapture={auto.take}>
      <div className="flex items-center gap-3 rounded-2xl bg-paper px-3.5 py-3 text-[16px]">
        <CompanyMark name="Swiggy" />
        <span className="font-medium">Swiggy</span>
        <span className="ml-auto text-[14.5px] text-muted">No answer</span>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {TIMES.map((t, i) => (
          <button key={t} type="button" aria-pressed={pick === i} onClick={() => setPick(pick === i ? null : i)} className={cx(small, "whitespace-nowrap !px-1", pick === i ? "bg-brand-tint text-brand shadow-[inset_0_0_0_1.5px_var(--color-brand)]" : "shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-paper")}>
            {t}
          </button>
        ))}
      </div>
      <p key={pick} className="ld-in mt-4 text-[15px] text-muted">{pick === null ? "No reminder set" : `We’ll remind you ${pick ? "tomorrow at 11 am" : "in 1 hour"}`}</p>
    </div>
  );
}

const START = [["TCS", "Swiggy"], ["Flipkart"], ["Razorpay", "Meta"], ["Zoho"]];
const MOVES: [string, number][] = [["TCS", 1], ["Razorpay", 3], ["Flipkart", 2], ["Swiggy", 1]];

function Board() {
  const box = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(START);
  const [round, setRound] = useState(0);
  const [step, setStep] = useState(0);
  const again = () => {
    setCols(START);
    setRound((r) => r + 1);
    setStep(0);
  };
  const auto = useAutoplay(box, again);
  useBeat(auto.running, `${round}-${step}`, step < MOVES.length ? 1500 : 2200, () => {
    if (step === MOVES.length) return again();
    setCols((c) => moveCard(c, ...MOVES[step]));
    setStep(step + 1);
  });
  return (
    <div ref={box} onPointerDownCapture={auto.take} onKeyDownCapture={auto.take}>
      <MiniBoard key={round} className={round > 0 ? "ld-in" : undefined} cols={cols} onMove={(name, to) => setCols((c) => moveCard(c, name, to))} />
    </div>
  );
}

export function Features() {
  return (
    <div className="mt-12 grid grid-cols-1 gap-4 lg:grid-cols-6">
      <Card className="lg:col-span-3" title="Drafts from your resume" sub="Edit it, then send from your Gmail."><Drafts /></Card>
      <Card className="lg:col-span-3" title="Sorts every reply" sub="Interviews first, noise out of the way."><Replies /></Card>
      <Card className="lg:col-span-2" title="Reminds you to call back" sub="Didn’t pick up? Pick a time."><Remind /></Card>
      <Card className="lg:col-span-4" title="Keeps every company in place" sub="Drag a card when something changes."><Board /></Card>
    </div>
  );
}
