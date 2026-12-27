import type { CSSProperties } from "react";
import { Logo } from "@/components/ui";
import { Play } from "./play";

const d = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;
const bar = "block h-2.5 rounded-full bg-line";

/** A company page is read; what it publishes comes out as contacts. */
export function ScanArt() {
  return (
    <Play className="flex h-full items-center justify-center gap-5 px-6 sm:gap-12">
      <div className="relative h-[232px] w-[42%] max-w-[260px] overflow-hidden rounded-[22px] bg-paper p-5">
        <div className="flex gap-1.5">
          <i className="size-2 rounded-full bg-[#ff5f57]" /><i className="size-2 rounded-full bg-[#febc2e]" /><i className="size-2 rounded-full bg-[#28c840]" />
        </div>
        <div className="mt-5 space-y-[17px]">
          <span className={`${bar} w-3/5`} />
          <span className={`${bar} ld-hit w-4/5`} style={d(0)} />
          <span className={`${bar} w-full`} />
          <span className={`${bar} ld-hit w-2/3`} style={d(420)} />
          <span className={`${bar} w-5/6`} />
          <span className={`${bar} ld-hit w-3/4`} style={d(840)} />
        </div>
        <span className="ld-scan absolute inset-x-0 top-4 h-0.5 bg-brand" />
      </div>
      <div className="space-y-3 text-[13px] font-semibold sm:text-[15px]">
        {["careers@", "Office phone", "hr@"].map((t, i) => (
          <div key={t} className="ld-chip flex h-[58px] w-[138px] items-center gap-3 rounded-[20px] bg-paper px-4 sm:w-[210px]" style={d(i * 420)}>
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-brand text-on-brand">
              <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d={i === 1 ? "M4 21V5l8-3 8 3v16M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4" : "M3 6h18v12H3zM3 7l9 7 9-7"} />
              </svg>
            </span>
            {t}
          </div>
        ))}
      </div>
    </Play>
  );
}

/** A resume on the left becomes lines of an email. */
export function DraftArt() {
  return (
    <Play className="relative mx-auto h-full w-[250px]">
      <div className="absolute left-0 top-10 h-[150px] w-[112px] -rotate-6 rounded-[18px] bg-paper p-4">
        <span className="block size-7 rounded-full bg-line-strong" />
        <span className={`${bar} mt-4 w-full`} />
        <span className={`${bar} mt-2.5 w-3/4`} />
        <span className={`${bar} mt-2.5 w-5/6`} />
      </div>
      <div className="absolute bottom-6 right-0 h-[172px] w-[178px] rounded-[22px] bg-brand p-5">
        {[60, 100, 88, 100, 46].map((w, i) => (
          <span key={i} className="ld-write mb-3.5 block h-2.5 rounded-full bg-on-brand/85" style={{ ...d(i * 260), width: `${w}%` }} />
        ))}
      </div>
    </Play>
  );
}

/** An email travels from you to the company. */
export function SendArt() {
  return (
    <Play className="grid h-full place-items-center">
      <div className="relative h-[150px] w-[290px]">
        <svg viewBox="0 0 290 150" className="absolute inset-0 text-line-strong" fill="none">
          <path d="M52 74C100 4 190 4 238 74" stroke="currentColor" strokeWidth="2" strokeDasharray="2 8" strokeLinecap="round" />
        </svg>
        <span className="absolute left-3 top-[70px] grid size-[72px] place-items-center rounded-[24px] bg-paper text-[16px] font-semibold">You</span>
        <span className="ld-got absolute right-3 top-[70px] grid size-[72px] place-items-center rounded-[24px] bg-brand text-[24px] font-semibold text-on-brand">K</span>
        <span className="ld-fly absolute left-0 top-0 grid h-9 w-12 place-items-center rounded-xl bg-ink text-canvas" style={{ offsetRotate: "0deg" }}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18v12H3zM3 7l9 7 9-7" /></svg>
        </span>
      </div>
    </Play>
  );
}

/** Fifteen minutes run out, the bell rings. */
export function RemindArt() {
  return (
    <Play className="grid h-full place-items-center">
      <div className="relative grid size-[164px] place-items-center">
        <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="7" strokeLinecap="round">
          <circle cx="50" cy="50" r="45" className="stroke-paper" />
          <circle cx="50" cy="50" r="45" pathLength="100" className="ld-ring stroke-brand" />
        </svg>
        <svg viewBox="0 0 24 24" className="ld-bell size-14 text-ink" fill="currentColor"><path d="M12 2a6.5 6.5 0 0 0-6.5 6.5c0 5-2 6.5-2 8h17c0-1.5-2-3-2-8A6.5 6.5 0 0 0 12 2M9.5 18.5a2.6 2.6 0 0 0 5 0z" /></svg>
      </div>
    </Play>
  );
}

/** One company crosses the board. */
export function BoardArt() {
  return (
    <Play className="grid h-full place-items-center px-6">
      <div className="relative grid h-[196px] w-full max-w-[300px] grid-cols-3 gap-2.5">
        {["#2f80ed", "#f2b01e", "#22a565"].map((c, i) => (
          <div key={c} className="rounded-[20px] bg-paper p-2">
            <i className="mx-auto mt-1 block size-2.5 rounded-full" style={{ background: c }} />
            <span className="mt-[62px] block h-9 rounded-xl bg-line" style={{ opacity: i === 2 ? 0 : 1 }} />
          </div>
        ))}
        {/* col width - 16px padding; the 26px in ld-hop is that padding plus the 10px gap */}
        <span className="ld-hop absolute left-2 top-8 grid h-[46px] w-[calc((100%-20px)/3-16px)] place-items-center rounded-xl bg-brand">
          <Logo className="size-6 text-on-brand [--logo-body:var(--color-on-brand)] [--logo-person:var(--color-brand)]" />
        </span>
      </div>
    </Play>
  );
}
