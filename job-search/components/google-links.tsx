import { googleSearches } from "@/lib/google";
import { cx } from "./ui";

export function GoogleLinks({ company, domain, className }: { company: string; domain?: string | null; className?: string }) {
  return (
    <div className={cx("flex flex-wrap items-center gap-2", className)}>
      <span className="text-[12.5px] text-muted max-sm:w-full">Search Google:</span>
      {googleSearches(company, domain).map((l) => (
        <a key={l.label} href={l.href} target="_blank" rel="noreferrer" className="chip flex h-7 items-center rounded-[10px] px-3 text-[12.5px] max-lg:h-10 max-lg:text-[13px] font-medium text-ink-soft transition-colors hover:border-line-strong hover:text-ink">
          {l.label}
        </a>
      ))}
    </div>
  );
}
