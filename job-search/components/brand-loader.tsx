import { cx } from "./ui";

/**
 * The Joblessly bag fills up from the bottom, the person appears, then the bag
 * comes close and settles. Pure CSS, so it shows before any JavaScript runs.
 */
export function BrandLoader({ fullScreen = false, className }: { fullScreen?: boolean; className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cx("flex flex-col items-center justify-center gap-5", fullScreen ? "app-canvas min-h-svh flex-1" : "min-h-[60vh]", className)}
    >
      <svg viewBox="0 0 32 32" className={cx("bl-bag", fullScreen ? "size-24" : "size-16")} aria-hidden>
        <defs>
          <clipPath id="bl-body">
            <rect x="2.5" y="8.5" width="27" height="20" rx="6" />
          </clipPath>
        </defs>
        <path d="M11.5 9V6.8A2.8 2.8 0 0 1 14.3 4h3.4a2.8 2.8 0 0 1 2.8 2.8V9" fill="none" stroke="var(--color-ink)" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="2.5" y="8.5" width="27" height="20" rx="6" fill="var(--tile-bg)" />
        <g clipPath="url(#bl-body)">
          <rect className="bl-fill" x="0" y="8.5" width="32" height="20" fill="var(--color-brand)" />
        </g>
        <rect x="3.1" y="9.1" width="25.8" height="18.8" rx="5.4" fill="none" stroke="var(--color-line-strong)" strokeWidth="1.2" className="bl-rim" />
        <g className="bl-person" fill="#ffffff">
          <circle cx="16" cy="16" r="3.6" />
          <path d="M9.6 26.2c.6-3.6 3.2-5.6 6.4-5.6s5.8 2 6.4 5.6" />
        </g>
      </svg>
      <p className={cx("bl-word font-display font-bold tracking-[-0.04em] text-ink", fullScreen ? "text-[26px]" : "text-[18px]")}>Joblessly</p>
    </div>
  );
}
