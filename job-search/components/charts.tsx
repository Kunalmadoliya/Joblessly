"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { cx } from "./ui";

export type Point = { day: string; value: number };

const W = 300;
const H = 96;
const GAP = 2;

const dayLabel = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function barPath(x: number, y: number, w: number, base: number) {
  const h = base - y;
  if (h <= 0) return "";
  const r = Math.min(4, w / 2, h);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

export function DailyBars({ title, data, className }: { title: string; data: Point[]; className?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const total = data.reduce((a, d) => a + d.value, 0);
  const slot = W / Math.max(1, data.length);
  const w = Math.max(1, slot - GAP);
  const active = hover !== null ? data[hover] : null;

  return (
    <figure className={cx("min-w-0", className)}>
      <figcaption className="flex items-baseline justify-between gap-3">
        <span className="text-[14px] font-semibold text-muted">{title}</span>
        <span className="tabular text-[13px] text-muted">{active ? `${dayLabel(active.day)}: ${active.value}` : "Last 30 days"}</span>
      </figcaption>
      <p className="display tabular mt-1 text-[36px] leading-none">{total.toLocaleString("en-IN")}</p>
      <div className="relative mt-4">
        <svg viewBox={`0 0 ${W} ${H + 1}`} preserveAspectRatio="none" className="block h-28 w-full overflow-visible" role="img" aria-label={`${title}: ${total} in the last 30 days, at most ${max} in a day`} onMouseLeave={() => setHover(null)}>
          <line x1={0} x2={W} y1={0.5} y2={0.5} className="stroke-line" strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
          {data.map((d, i) => {
            const x = i * slot + GAP / 2;
            const y = H - (d.value / max) * (H - 4);
            return (
              <g key={d.day}>
                <path d={barPath(x, d.value ? Math.min(y, H - 2) : H, w, H)} className={cx("transition-opacity", hover === null || hover === i ? "fill-brand" : "fill-brand opacity-35")} />
                <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} />
              </g>
            );
          })}
          <line x1={0} x2={W} y1={H + 0.5} y2={H + 0.5} className="stroke-line-strong" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="tabular absolute -top-2 right-0 -translate-y-full text-[11px] text-muted">{max}</span>
      </div>
      <div className="tabular mt-1.5 flex justify-between text-[11px] text-muted">
        <span>{data[0] ? dayLabel(data[0].day) : ""}</span>
        <span>{data.at(-1) ? dayLabel(data.at(-1)!.day) : ""}</span>
      </div>
      <details className="mt-2 text-[12px] text-muted">
        <summary className="cursor-pointer font-semibold">Show as table</summary>
        <table className="tabular mt-2 w-full text-left">
          <tbody>
            {data.filter((d) => d.value).map((d) => (
              <tr key={d.day} className="border-b border-line">
                <td className="py-1">{dayLabel(d.day)}</td>
                <td className="py-1 text-right font-semibold text-ink">{d.value}</td>
              </tr>
            ))}
            {data.every((d) => !d.value) && <tr><td className="py-1">No activity.</td></tr>}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

const SERIES = ["var(--color-series-1)", "var(--color-series-2)", "var(--color-series-3)"];
const plain = (n: number) => n.toLocaleString("en-IN");

/** The smallest clean number that fits the data: 4, 10, 20, 40, 100 and so on. Always splits in two. */
function niceMax(v: number) {
  if (v <= 4) return 4;
  const unit = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 4, 6, 8, 10].map((m) => m * unit).find((m) => m >= v) ?? v;
}

/** How the period compares with the one just before it. */
export function Change({ now, before, format = plain, days }: { now: number; before: number; format?: (n: number) => string; days: number }) {
  const diff = now - before;
  const text = diff === 0 ? "Same as" : `${format(Math.abs(diff))} ${diff > 0 ? "more" : "fewer"} than`;
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
      {diff !== 0 && (
        <svg viewBox="0 0 12 12" className={cx("size-3", diff > 0 ? "text-good" : "rotate-180 text-muted")} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 10V2M2.5 5.5 6 2l3.5 3.5" /></svg>
      )}
      {text} the {days} days before
    </span>
  );
}

export type Line<K extends string> = { key: K; label: string; total: number };

/** One line with a soft fill, or up to three lines with a legend. Hover, touch or arrow keys read a day. */
export function LineChart<K extends string>({ title, note, points, lines, format = plain, tall }: { title: string; note?: React.ReactNode; points: ({ day: string } & Record<K, number>)[]; lines: Line<K>[]; format?: (n: number) => string; tall?: boolean }) {
  const [at, setAt] = useState<number | null>(null);
  const last = points.length - 1;
  const max = niceMax(Math.max(0, ...points.flatMap((p) => lines.map((l) => p[l.key]))));
  const x = (i: number) => (last > 0 ? (i / last) * 100 : 50);
  const y = (v: number) => 100 - (v / max) * 100;
  const path = (k: K) => points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p[k])}`).join("");
  const solo = lines.length === 1;
  const read = at !== null ? points[at] : null;

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setAt(Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * last));
  };
  const step = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (at ?? last) - 1, ArrowRight: (at ?? last) + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(0, to)));
  };

  return (
    <figure className="min-w-0">
      <figcaption>
        <span className="text-[14px] font-medium text-muted">{title}</span>
        {solo && <span className="mt-1 block text-[30px] font-semibold leading-tight tracking-[-0.02em]">{format(lines[0].total)}</span>}
        {note && <span className="mt-0.5 block">{note}</span>}
      </figcaption>
      {!solo && (
        <ul className="mt-3 flex flex-wrap gap-x-7 gap-y-3">
          {lines.map((l, i) => (
            <li key={l.key}>
              <span className="flex items-center gap-2 text-[13.5px] text-muted"><span aria-hidden className="h-0.5 w-4 rounded-full" style={{ background: SERIES[i] }} />{l.label}</span>
              <span className="mt-0.5 block text-[24px] font-semibold leading-tight tracking-[-0.02em]">{format(l.total)}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 flex gap-3">
        <div
          className={cx("relative min-w-0 flex-1 touch-pan-y rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-brand", tall ? "h-56" : "h-32")}
          tabIndex={0}
          role="group"
          aria-label={`${title}, last ${points.length} days. Use the arrow keys to read each day.`}
          onPointerMove={move}
          onPointerDown={move}
          onPointerLeave={() => setAt(null)}
          onBlur={() => setAt(null)}
          onKeyDown={step}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            {[0, 50, 100].map((g) => <line key={g} x1={0} x2={100} y1={g} y2={g} className={g === 100 ? "stroke-line-strong" : "stroke-line"} vectorEffect="non-scaling-stroke" />)}
            {solo && <path d={`${path(lines[0].key)}L${x(last)},100L${x(0)},100Z`} fill={SERIES[0]} opacity={0.1} />}
            {lines.map((l, i) => <path key={l.key} d={path(l.key)} fill="none" stroke={SERIES[i]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
            {at !== null && <line x1={x(at)} x2={x(at)} y1={0} y2={100} className="stroke-muted" vectorEffect="non-scaling-stroke" />}
          </svg>
          {read && lines.map((l, i) => <span key={l.key} aria-hidden className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-sheet" style={{ left: `${x(at!)}%`, top: `${y(read[l.key])}%`, background: SERIES[i] }} />)}
          {read && (
            <div role="status" className={cx("pointer-events-none absolute top-0 z-10 w-max rounded-xl border border-line bg-sheet px-3 py-2 text-[13px] shadow-[0_10px_24px_-12px_rgb(16_24_40/0.3)]", x(at!) > 55 ? "-translate-x-full" : "")} style={{ left: `calc(${x(at!)}% + ${x(at!) > 55 ? -12 : 12}px)` }}>
              <p className="text-muted">{dayLabel(read.day)}</p>
              {lines.map((l, i) => (
                <p key={l.key} className="mt-1 flex items-center gap-2">
                  <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ background: SERIES[i] }} />
                  <span className="font-semibold">{format(read[l.key])}</span>
                  <span className="text-muted">{l.label}</span>
                </p>
              ))}
            </div>
          )}
        </div>
        <div aria-hidden className="tabular relative w-9 shrink-0 text-[12px] text-muted">
          {[max, max / 2, 0].map((v, i) => <span key={i} className="absolute left-0 -translate-y-1/2" style={{ top: `${i * 50}%` }}>{v >= 10_000 ? Intl.NumberFormat("en-IN", { notation: "compact" }).format(v) : plain(v)}</span>)}
        </div>
      </div>
      <div className="tabular mr-12 mt-2.5 flex justify-between text-[12px] text-muted">
        <span>{points[0] ? dayLabel(points[0].day) : ""}</span>
        <span>{points[last] ? dayLabel(points[last].day) : ""}</span>
      </div>
      <details className="mt-3 text-[13px] text-muted">
        <summary className="w-fit cursor-pointer hover:text-ink">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="tabular w-full text-left">
            <thead><tr className="border-b border-line"><th className="py-1.5 font-medium">Day</th>{lines.map((l) => <th key={l.key} className="py-1.5 text-right font-medium">{l.label}</th>)}</tr></thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.day} className="border-b border-line"><td className="py-1.5">{dayLabel(p.day)}</td>{lines.map((l) => <td key={l.key} className="py-1.5 text-right text-ink">{format(p[l.key])}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}

/** Names with a bar and a number each. The longest bar is the biggest number, or `of` when the rows are parts of one whole. */
export function BarList({ title, hint, rows, of, empty }: { title: string; hint: string; rows: { label: string; value: number; note?: string }[]; of?: number; empty: string }) {
  const top = Math.max(1, of ?? Math.max(0, ...rows.map((r) => r.value)));
  return (
    <figure className="min-w-0">
      <figcaption>
        <span className="text-[16px] font-semibold">{title}</span>
        <span className="mt-0.5 block text-[13.5px] text-muted">{hint}</span>
      </figcaption>
      {rows.every((r) => r.value === 0) ? (
        <p className="mt-5 text-[14px] text-muted">{empty}</p>
      ) : (
        <ul className="mt-5 space-y-4">
          {rows.map((r) => (
            <li key={r.label}>
              <div className="flex items-baseline justify-between gap-4 text-[14px]">
                <span className="min-w-0 truncate">{r.label}</span>
                <span className="tabular shrink-0"><span className="font-semibold">{plain(r.value)}</span>{r.note && <span className="ml-2 text-muted">{r.note}</span>}</span>
              </div>
              <div aria-hidden className="mt-1.5 h-2 rounded-r bg-paper">
                <div className="h-full rounded-r bg-series-1 transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${(r.value / top) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
