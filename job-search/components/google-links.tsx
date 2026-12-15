import { googleSearches } from "@/lib/google";
import { cx } from "./ui";

export function GoogleLinks({ company, domain, className }: { company: string; domain?: string | null; className?: string }) {
  return (
    <div className={cx("flex flex-wrap items-center gap-2", className)}>
      <span className="text-[13px] font-semibold">Search Google for</span>
      {googleSearches(company, domain).map((l) => (
        <a key={l.label} href={l.href} target="_blank" rel="noreferrer" className="flex h-8 items-center rounded-full border border-line-strong bg-sheet px-3 text-[13px] font-semibold hover:border-ink">
          {l.label}
        </a>
      ))}
    </div>
  );
}
