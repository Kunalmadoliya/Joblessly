"use client";

import { useState } from "react";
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
