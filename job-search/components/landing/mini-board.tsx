"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";
import { LOGOS } from "./logos";

const COLUMNS = [
  ["To call", "#2f80ed"],
  ["Called", "#7a5af8"],
  ["Awaiting", "#f2b01e"],
  ["Selected", "#22a565"],
] as const;

export function CompanyMark({ name, className }: { name: string; className?: string }) {
  const logo = LOGOS.find((l) => l.name === name);
  return (
    <span aria-hidden className={cx("grid shrink-0 place-items-center", className ?? "size-9 rounded-[11px]")} style={{ background: logo?.color, boxShadow: logo?.color === "#ffffff" ? "inset 0 0 0 1px #e2e8ee" : undefined }}>
      <svg viewBox="0 0 24 24" className="size-[62%]" fill="#fff">{logo?.paths.map((p) => <path key={p.d} d={p.d} fill={p.fill} />)}</svg>
    </span>
  );
}

export const moveCard = (cols: string[][], name: string, to: number) => cols.map((c, i) => (i === to ? [...c.filter((n) => n !== name), name] : c.filter((n) => n !== name)));

type Point = { x: number; y: number };
type Drag = { el: HTMLElement; name: string; from: number; x: number; y: number; moved: boolean };

const cardsIn = (root: HTMLElement | null) => [...(root?.querySelectorAll<HTMLElement>("[data-card]") ?? [])];
// Layout offsets ignore transforms, so a card that is mid-glide still reports its resting place.
const where = (el: HTMLElement): Point => ({ x: el.offsetLeft, y: el.offsetTop });
const saveSpots = (root: HTMLElement | null, spots: Map<string, Point>) => cardsIn(root).forEach((el) => spots.set(el.dataset.card!, where(el)));

function glide(el: HTMLElement, from: Point) {
  const to = where(el);
  const [dx, dy] = [from.x - to.x, from.y - to.y];
  if ((!dx && !dy) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const lifted = { position: "relative", zIndex: 5 };
  el.animate([{ ...lifted, transform: `translate(${dx}px, ${dy}px)` }, { ...lifted, transform: "none" }], { duration: Math.min(520, 200 + Math.hypot(dx, dy)), easing: "cubic-bezier(0.25, 0.8, 0.25, 1)" });
}

/** A working board. Drag a card, click it to send it one column on, or use the arrow keys. */
export function MiniBoard({ cols, onMove, className, roomy = false }: { cols: string[][]; onMove: (name: string, to: number) => void; className?: string; roomy?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const seen = useRef(new Map<string, Point>());
  const drag = useRef<Drag | null>(null);
  const dragged = useRef(false);
  const refocus = useRef<string | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [said, setSaid] = useState("");

  const remember = () => saveSpots(root.current, seen.current);

  // Cards change parents when they move, so each one glides from where it was last seen.
  useLayoutEffect(() => {
    for (const el of cardsIn(root.current)) {
      const from = seen.current.get(el.dataset.card!);
      if (from) glide(el, from);
      if (refocus.current === el.dataset.card) el.focus({ preventScroll: true });
    }
    refocus.current = null;
    saveSpots(root.current, seen.current);
  }, [cols]);

  const move = (name: string, to: number) => {
    onMove(name, to);
    setSaid(`${name} moved to ${COLUMNS[to][0]}`);
  };
  const columnAt = (x: number, y: number) =>
    [...(root.current?.querySelectorAll("[data-col]") ?? [])].findIndex((c) => {
      const r = c.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });

  const release = (x: number, y: number, cancelled = false) => {
    const d = drag.current;
    drag.current = null;
    setOver(null);
    if (!d?.moved) return;
    const to = cancelled ? -1 : columnAt(x, y);
    const rest = where(d.el);
    const from = { x: rest.x + x - d.x, y: rest.y + y - d.y };
    d.el.style.transform = "";
    delete d.el.dataset.held;
    if (to < 0 || to === d.from) return glide(d.el, from);
    seen.current.set(d.name, from);
    move(d.name, to);
  };

  return (
    <div ref={root} className={cx("relative grid grid-cols-2 gap-2 sm:grid-cols-4", className)}>
      {COLUMNS.map(([title, color], i) => (
        <div key={title} data-col data-t={`col${i}`} className={cx("rounded-xl p-2 transition-shadow duration-150", roomy ? "bg-sheet" : "min-h-[152px] bg-paper sm:min-h-[208px]", over === i && "shadow-[inset_0_0_0_1.5px_var(--color-brand)]")}>
          <p className="flex items-center gap-2 px-1 pb-2.5 pt-1 text-[14px] font-medium sm:text-[15px]">
            <i className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />
            {title}
          </p>
          <div className="grid gap-1.5">
            {cols[i].map((name) => (
              <button
                key={name}
                type="button"
                data-card={name}
                data-t={name}
                aria-label={`${name}, ${title}. Move with the arrow keys.`}
                className={cx("ld-card", roomy ? "bg-paper" : "bg-sheet")}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  remember();
                  dragged.current = false;
                  drag.current = { el: e.currentTarget, name, from: i, x: e.clientX, y: e.clientY, moved: false };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={(e) => {
                  const d = drag.current;
                  if (!d) return;
                  const [dx, dy] = [e.clientX - d.x, e.clientY - d.y];
                  if (!d.moved && Math.hypot(dx, dy) < 5) return;
                  d.moved = dragged.current = true;
                  d.el.dataset.held = "";
                  d.el.style.transform = `translate(${dx}px, ${dy}px) rotate(2deg)`;
                  setOver(columnAt(e.clientX, e.clientY));
                }}
                onPointerUp={(e) => release(e.clientX, e.clientY)}
                onPointerCancel={(e) => release(e.clientX, e.clientY, true)}
                onClick={() => {
                  if (dragged.current) return;
                  remember();
                  refocus.current = name;
                  move(name, (i + 1) % COLUMNS.length);
                }}
                onKeyDown={(e) => {
                  const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : -1;
                  if (to < 0 || to >= COLUMNS.length) return;
                  e.preventDefault();
                  remember();
                  dragged.current = false;
                  refocus.current = name;
                  move(name, to);
                }}
              >
                <CompanyMark name={name} className="size-7 rounded-lg" />
                <span className="truncate">{name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}
