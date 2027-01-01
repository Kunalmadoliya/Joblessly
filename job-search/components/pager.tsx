import { pageButtons } from "@/lib/pages";
import { cx } from "./ui";

const cell = "tabular grid h-8 min-w-8 max-lg:h-10 max-lg:min-w-10 place-items-center rounded-[9px] px-1.5 text-[13.5px] font-medium transition-colors";
const idle = "text-muted hover:bg-ink/[0.05] hover:text-ink disabled:pointer-events-none disabled:opacity-35";

const Arrow = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);

/** Page 1 to the last page, with arrows on both sides. Nothing when everything fits on one page. */
export function Pager({ page, pages, onChange, label, busy = false, className }: { page: number; pages: number; onChange: (page: number) => void; label: string; busy?: boolean; className?: string }) {
  if (pages < 2) return null;
  return (
    <nav aria-label={label} aria-busy={busy} className={cx("flex items-center gap-1", className)}>
      <button className={cx(cell, idle)} aria-label="Previous page" disabled={busy || page === 1} onClick={() => onChange(page - 1)}><Arrow d="M15 18l-6-6 6-6" /></button>
      {pageButtons(page, pages).map((n, i) =>
        n === null ? (
          <span key={`gap-${i}`} aria-hidden className={cx(cell, "text-muted")}>…</span>
        ) : (
          <button key={n} aria-label={`Page ${n}`} aria-current={n === page ? "page" : undefined} disabled={busy} onClick={() => n !== page && onChange(n)} className={cx(cell, n === page ? "bg-brand-tint text-brand-soft" : idle)}>{n}</button>
        ),
      )}
      <button className={cx(cell, idle)} aria-label="Next page" disabled={busy || page === pages} onClick={() => onChange(page + 1)}><Arrow d="M9 18l6-6-6-6" /></button>
    </nav>
  );
}
