import { cx } from "./ui";

function Cloud({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 10a7 7 0 0 1 7-7 9 9 0 0 1 16-1 6.5 6.5 0 0 1 9 6.5V10a2 2 0 0 1-2 2H2a2 2 0 0 1-2-2z" />
    </g>
  );
}

function Clouds() {
  return (
    <>
      <Cloud x={18} y={22} s={0.9} />
      <Cloud x={92} y={10} s={0.7} />
      <Cloud x={150} y={30} s={1.05} />
    </>
  );
}

export function BrandLoader({ fullScreen = false, className }: { fullScreen?: boolean; className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cx(
        "grid w-full place-items-center",
        fullScreen ? "app-canvas min-h-svh flex-1" : className?.includes("min-h-") ? "" : "min-h-[calc(100svh-12rem)]",
        className,
      )}
    >
      <div className="flex flex-col items-center gap-4">
        <svg viewBox="0 0 200 128" className="bl-scene h-auto w-[220px] sm:w-[260px]" aria-hidden>
          <defs>
            <linearGradient id="bl-fade" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.2" stopColor="#fff" stopOpacity="1" />
              <stop offset="0.8" stopColor="#fff" stopOpacity="1" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
            <mask id="bl-edges" maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="128">
              <rect width="200" height="128" fill="url(#bl-fade)" />
            </mask>
          </defs>

          <circle cx="100" cy="70" r="50" fill="var(--color-brand-tint)" />
          <g mask="url(#bl-edges)">
            <g className="bl-clouds" fill="var(--color-line)">
              <Clouds />
              <g transform="translate(200 0)">
                <Clouds />
              </g>
            </g>
            <line className="bl-ground" x1="0" x2="200" y1="113" y2="113" stroke="var(--color-line-strong)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="16 10" />
          </g>

          <ellipse className="bl-shadow" cx="100" cy="114" rx="20" ry="2.6" fill="var(--color-ink)" opacity="0.12" />

          <g transform="translate(100 0)">
            <g className="bl-body" stroke="var(--color-ink)" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <g transform="translate(0 57)">
                <line className="bl-arm-back" x1="0" y1="0" x2="0" y2="21" strokeWidth="5" opacity="0.45" />
              </g>
              <g transform="translate(0 82)">
                <path className="bl-leg-back" d="M0 0v26.5h5" strokeWidth="5.5" opacity="0.45" />
                <path className="bl-leg-front" d="M0 0v26.5h5" strokeWidth="5.5" />
              </g>
              <rect x="-6.5" y="51" width="13" height="34" rx="6.5" fill="var(--color-ink)" stroke="none" />
              <path d="M-3 53l3 5 3-5" stroke="var(--color-canvas)" strokeWidth="1.6" />
              <g className="bl-head">
                <circle cx="1" cy="39" r="11" fill="var(--color-canvas)" strokeWidth="4" />
                <circle cx="5" cy="37.5" r="1.4" fill="var(--color-ink)" stroke="none" />
                <circle cx="9.5" cy="37.5" r="1.4" fill="var(--color-ink)" stroke="none" />
                <path d="M3.5 42.5q3.4 2.8 7 0" strokeWidth="1.8" />
              </g>
              <g transform="translate(0 57)">
                <g className="bl-arm-front">
                  <line x1="0" y1="0" x2="0" y2="21" strokeWidth="5" />
                  <g transform="translate(0 21)">
                    <g className="bl-bag">
                      <path d="M-4.5 6V3a2.5 2.5 0 0 1 2.5-2.5h4A2.5 2.5 0 0 1 4.5 3v3" strokeWidth="2.4" />
                      <rect x="-11" y="5.5" width="22" height="16" rx="4" fill="var(--color-brand)" stroke="none" />
                      <rect x="-11" y="11" width="22" height="2.4" fill="var(--color-on-brand)" opacity="0.35" stroke="none" />
                      <rect x="-2.2" y="9.8" width="4.4" height="4.8" rx="1.2" fill="var(--color-on-brand)" stroke="none" />
                    </g>
                  </g>
                </g>
              </g>
            </g>
          </g>
        </svg>

        <div className="flex flex-col items-center gap-1.5">
          <p className="font-display text-[22px] font-bold tracking-[-0.04em] text-ink sm:text-[26px]">Joblessly</p>
          <p className="flex items-center gap-1 text-[13px] text-muted">
            On the way
            <span className="bl-dot" />
            <span className="bl-dot [animation-delay:150ms]" />
            <span className="bl-dot [animation-delay:300ms]" />
          </p>
        </div>
      </div>
    </div>
  );
}
