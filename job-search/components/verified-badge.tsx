import { cx } from "./ui";

/**
 * Google has verified sending (gmail.send) only, not reading (gmail.modify). Keep "sending" in the text, and don't show
 * this next to a button that asks to read mail: Google shows its "unverified app" warning there.
 */
export function VerifiedBadge({ pill = false, className }: { pill?: boolean; className?: string }) {
  return (
    <span className={cx("inline-flex gap-1.5 text-left text-[13px] leading-5 text-muted", pill ? "items-center whitespace-nowrap rounded-full border border-line bg-sheet max-sm:py-1 max-sm:pl-1.5 max-sm:pr-3 max-sm:text-[12px] py-1.5 pl-2 pr-3.5 sm:text-[14.5px]" : "items-start", className)}>
      <svg viewBox="1 1 22 22" className={cx("shrink-0", pill ? "size-4 sm:size-[22px]" : "mt-px size-[18px]")} aria-hidden>
        <path className="fill-brand" d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" />
        <path className="stroke-on-brand" d="m8.4 12.2 2.4 2.4 4.8-4.9" fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span><span className="font-medium text-ink">Verified by Google</span> for Gmail sending</span>
    </span>
  );
}
