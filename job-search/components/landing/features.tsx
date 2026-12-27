"use client";

import { useState, type ReactNode } from "react";
import { cx } from "@/components/ui";
import { CompanyMark, MiniBoard, moveCard } from "./mini-board";

const small = "inline-flex h-9 items-center justify-center rounded-lg px-3 text-[12.5px] font-medium transition-[background-color,transform,box-shadow] duration-150 active:scale-[0.97] sm:h-8";

function Card({ title, sub, className, children }: { title: string; sub: string; className?: string; children: ReactNode }) {
  return (
    <article className={cx("reveal flex flex-col rounded-[18px] border border-line bg-sheet p-5 sm:p-6", className)}>
      <h3 className="text-[15.5px] font-semibold tracking-[-0.01em]">{title}</h3>
      <p className="mt-0.5 text-[13.5px] text-muted">{sub}</p>
      <div className="mt-auto pt-6">{children}</div>
    </article>
  );
}

const DRAFTS = [
  "Hi team, I built a live shipment tracker in React for my final year. Could I show it to you this week?",
  "Hi, I'm a 2026 graduate who ships React apps. My shipment tracker is live. Do you have ten minutes to see it?",
  "Hello, I'm looking for a frontend role. I built and run a live shipment tracker. May I send you the link?",
];

function Drafts() {
  const [n, setN] = useState(0);
  const [text, setText] = useState(DRAFTS[0]);
  const [sent, setSent] = useState(false);
  const rewrite = () => {
    const next = (n + 1) % DRAFTS.length;
    setN(next);
    setText(DRAFTS[next]);
    setSent(false);
  };
  return (
    <div className="rounded-[13px] bg-paper p-4">
      <p className="text-[12.5px] text-muted">To jobs@meta.com</p>
      <p className="mt-0.5 text-[14px] font-medium">Frontend fresher, 2026 batch</p>
      <textarea key={n} aria-label="Draft email" value={text} readOnly={sent} onChange={(e) => setText(e.target.value)} spellCheck={false} className="ld-in mt-1.5 block h-[88px] w-full resize-none bg-transparent text-[16px] leading-[1.6] text-ink-soft outline-none sm:h-[66px] sm:text-[13px]" />
      <div className="mt-3 flex items-center gap-2">
        <button type="button" disabled={sent} onClick={() => setSent(true)} className={cx(small, sent ? "bg-good text-white" : "bg-brand text-on-brand hover:bg-brand-soft")}>{sent ? "Sent" : "Send"}</button>
        <button type="button" onClick={rewrite} className={cx(small, "border border-line bg-sheet hover:border-line-strong")}>Rewrite</button>
        <span role="status" className="ml-auto truncate text-[12px] font-medium text-muted">{sent ? "Demo, nothing was sent" : "Aarav_resume.pdf"}</span>
      </div>
    </div>
  );
}

const REPLIES = [
  { from: "Zoho", subject: "Next step: technical round", tag: "Interview", text: "Can you join a video call on Thursday at 11 am?" },
  { from: "Razorpay", subject: "Your online assessment", tag: "Assessment", text: "Please finish the coding test within 3 days." },
  { from: "Infosys", subject: "We got your application", tag: "Received", text: "Thank you. Our team will review it soon." },
];

/** One reply is always open, so the card never changes height. */
function Replies() {
  const [open, setOpen] = useState(0);
  return (
    <div className="grid gap-[7px]">
      {REPLIES.map((r, i) => (
        <button key={r.from} type="button" aria-expanded={open === i} onClick={() => setOpen(i)} className="block w-full rounded-[11px] bg-paper px-3 py-2.5 text-left">
          <span className="flex items-center gap-2.5">
            <CompanyMark name={r.from} />
            <span className="min-w-0 flex-1 leading-snug">
              <span className="block text-[13px] font-medium">{r.from}</span>
              <span className="block truncate text-[12.5px] text-muted">{r.subject}</span>
            </span>
            <span className={cx("rounded-md px-2 py-0.5 text-[11.5px] font-medium", r.tag === "Received" ? "bg-sheet text-muted" : "bg-brand-tint text-brand")}>{r.tag}</span>
          </span>
          <span className="ld-fold" data-open={open === i || undefined}>
            <span className="overflow-hidden text-[12.5px] text-ink-soft">
              <span className="block h-[30px] truncate pl-10 pt-2">{r.text}</span>
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

const TIMES = ["In 1 hour", "Tomorrow 11 am"];

function Remind() {
  const [pick, setPick] = useState<number | null>(1);
  return (
    <div>
      <div className="flex items-center gap-2.5 rounded-[11px] bg-paper px-3 py-2.5 text-[13px]">
        <CompanyMark name="Swiggy" />
        <span className="font-medium">Swiggy</span>
        <span className="ml-auto text-[12.5px] text-muted">No answer</span>
      </div>
      <div className="mt-[7px] grid grid-cols-2 gap-[7px]">
        {TIMES.map((t, i) => (
          <button key={t} type="button" aria-pressed={pick === i} onClick={() => setPick(pick === i ? null : i)} className={cx(small, "px-1", pick === i ? "bg-brand-tint text-brand shadow-[inset_0_0_0_1.5px_var(--color-brand)]" : "shadow-[inset_0_0_0_1px_var(--color-line)] hover:bg-paper")}>
            {t}
          </button>
        ))}
      </div>
      <p role="status" className="mt-3 text-[12.5px] text-muted">{pick === null ? "No reminder set" : `We’ll remind you ${pick ? "tomorrow at 11 am" : "in 1 hour"}`}</p>
    </div>
  );
}

function Board() {
  const [cols, setCols] = useState([["TCS", "Swiggy"], ["Flipkart"], ["Razorpay", "Meta"], ["Zoho"]]);
  return <MiniBoard cols={cols} onMove={(name, to) => setCols((c) => moveCard(c, name, to))} />;
}

export function Features() {
  return (
    <div className="mt-11 grid gap-4 md:grid-cols-6">
      <Card className="md:col-span-3" title="Drafts from your resume" sub="Edit it, then send from your Gmail."><Drafts /></Card>
      <Card className="md:col-span-3" title="Sorts every reply" sub="Interviews first, noise out of the way."><Replies /></Card>
      <Card className="md:col-span-6 lg:col-span-2" title="Reminds you to call back" sub="Didn’t pick up? Pick a time."><Remind /></Card>
      <Card className="md:col-span-6 lg:col-span-4" title="Keeps every company in place" sub="Drag a card when something changes."><Board /></Card>
    </div>
  );
}
