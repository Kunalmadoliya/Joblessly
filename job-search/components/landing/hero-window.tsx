"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui";

const SCREENS = [
  { id: "company", label: "Find contacts", url: "joblessly.app/companies/freshworks", alt: "A company page in Joblessly with its phone number, emails and call log" },
  { id: "board", label: "Track every company", url: "joblessly.app/board", alt: "The Joblessly board with companies in To call, Called, Awaiting, Selected and Rejected" },
  { id: "home", label: "Plan your day", url: "joblessly.app", alt: "The Joblessly home page with company search, recent searches and credits" },
] as const;

const STEP_MS = 5200;
const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribeReduce = (cb: () => void) => {
  const m = matchMedia(REDUCE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};

/** Real product screenshots in an app window. Advances on a visible timer, pauses on hover or off screen, never with reduced motion. */
export function HeroWindow() {
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState(false);
  const [hover, setHover] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const still = useSyncExternalStore(subscribeReduce, () => matchMedia(REDUCE).matches, () => true);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.35 });
    if (root.current) io.observe(root.current);
    return () => {
      io.disconnect();
    };
  }, []);

  const running = visible && !hover && !still;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setActive((v) => (v + 1) % SCREENS.length), STEP_MS);
    return () => clearTimeout(t);
  }, [running, active]);

  return (
    <div ref={root} className="relative mx-auto max-w-[1180px]" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div role="tablist" aria-label="Product screens" className="relative z-10 mx-auto mb-5 flex w-fit max-w-full gap-1 overflow-x-auto rounded-full border border-line bg-sheet p-1 shadow-[0_8px_24px_-16px_rgb(16_32_52/0.3)]">
        {SCREENS.map((s, i) => (
          <button
            key={s.id}
            role="tab"
            aria-selected={i === active}
            onClick={() => setActive(i)}
            className={cx(
              "relative shrink-0 overflow-hidden rounded-full px-3 py-2 text-[12.5px] font-semibold sm:px-4 sm:text-[13.5px] transition-colors duration-200",
              i === active ? "bg-paper text-ink" : "text-muted hover:text-ink",
            )}
          >
            {s.label}
            {i === active && !still && (
              <span aria-hidden className="absolute inset-x-4 bottom-1 h-[2px] overflow-hidden rounded-full bg-line">
                <span
                  key={`${active}-${running}`}
                  className="hero-progress block h-full origin-left rounded-full bg-brand"
                  style={{ animationDuration: `${STEP_MS}ms`, animationPlayState: running ? "running" : "paused" }}
                />
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="relative overflow-hidden rounded-[22px] border border-line bg-sheet p-1.5 shadow-[0_50px_100px_-50px_rgb(16_32_52/0.45)] md:p-2">
        <div className="flex items-center gap-3 px-2.5 pb-2 pt-1 md:px-3">
          <span className="flex gap-1.5" aria-hidden>
            <span className="size-2.5 rounded-full bg-line-strong" />
            <span className="size-2.5 rounded-full bg-line-strong" />
            <span className="size-2.5 rounded-full bg-line-strong" />
          </span>
          <span className="mx-auto flex h-7 min-w-0 items-center gap-1.5 rounded-full bg-paper px-3 text-[12px] font-medium text-muted md:w-80">
            <svg viewBox="0 0 16 16" className="size-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
              <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
            </svg>
            <span className="truncate">{SCREENS[active].url}</span>
          </span>
          <span className="hidden w-[46px] md:block" aria-hidden />
        </div>
        <div className="relative aspect-[16/10] overflow-hidden rounded-[14px] border border-line bg-canvas">
          {SCREENS.map((s, i) => (
            <div
              key={s.id}
              role="tabpanel"
              aria-hidden={i !== active}
              className={cx(
                "absolute inset-0 transition-[opacity,transform] duration-700 ease-[var(--ease-out)] motion-reduce:transition-none",
                i === active ? "opacity-100" : "pointer-events-none scale-[1.015] opacity-0",
              )}
            >
              <Image src={`/shots/${s.id}-light.jpg`} alt={s.alt} fill priority={i === 0} sizes="(min-width: 1200px) 1180px, 100vw" className="object-cover object-top dark:hidden" />
              <Image src={`/shots/${s.id}-dark.jpg`} alt={s.alt} fill sizes="(min-width: 1200px) 1180px, 100vw" className="hidden object-cover object-top dark:block" />
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-x-0 -bottom-px h-[28%] bg-gradient-to-t from-[var(--landing-bg)] via-[var(--landing-bg)]/70 to-transparent" />
    </div>
  );
}
