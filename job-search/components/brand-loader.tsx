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
            <g className="bl-body" strokeLinecap="round" strokeLinejoin="round">
              <g transform="translate(0 39)">
                <g className="bl-arm-back">
                  <path d="M-3.4 -1.5h6.8l-.9 15.5h-5z" fill="#d9a07c" stroke="#d9a07c" strokeWidth="1.2" />
                  <path d="M-4.2 -2.2h8.4l-.5 8.2h-7.4z" fill="#d68f26" stroke="#d68f26" strokeWidth="1.6" />
                  <g transform="translate(0 14)">
                    <g className="bl-fore-back">
                      <circle r="3.6" fill="#d9a07c" />
                      <path d="M-2.9 0h5.8l-.7 11.5h-4.4z" fill="#d9a07c" stroke="#d9a07c" strokeWidth="1.2" />
                      <ellipse cx="0.6" cy="13" rx="3" ry="3.4" fill="#d9a07c" />
                    </g>
                  </g>
                </g>
              </g>

              <g transform="translate(0 70)">
                <g className="bl-thigh-back">
                  <path d="M-5.6 -3h11.2l-1 24h-9z" fill="#27344a" stroke="#27344a" strokeWidth="1.6" />
                  <g transform="translate(0 21)">
                    <g className="bl-shin-back">
                      <circle r="5.3" fill="#27344a" />
                      <path d="M-4.4 0h8.8l-1 17.5h-6.8z" fill="#27344a" stroke="#27344a" strokeWidth="1.6" />
                      <g transform="translate(0 17.5)">
                        <path d="M-4.4 -1.2h8l1.1 2.6c4.6.5 6.3 1.6 6.3 4v1.4h-15.4z" fill="var(--color-ink)" opacity="0.7" stroke="none" />
                      </g>
                    </g>
                  </g>
                </g>
              </g>

              <rect x="-8.6" y="60" width="17.2" height="15" rx="6" fill="#33435e" />
              <path d="M-9.2 41c0-4.6 3.9-7 9.2-7s9.2 2.4 9.2 7l-.9 25.5c0 3.2-3.6 4.2-8.3 4.2s-8.3-1-8.3-4.2z" fill="#f2a83b" />
              <path d="M-8.6 66.2h17.2" stroke="#d68f26" strokeWidth="1.4" opacity="0.7" />

              <g transform="translate(0 70)">
                <g className="bl-thigh-front">
                  <path d="M-5.6 -3h11.2l-1 24h-9z" fill="#3a4a66" stroke="#3a4a66" strokeWidth="1.6" />
                  <g transform="translate(0 21)">
                    <g className="bl-shin-front">
                      <circle r="5.3" fill="#3a4a66" />
                      <path d="M-4.4 0h8.8l-1 17.5h-6.8z" fill="#3a4a66" stroke="#3a4a66" strokeWidth="1.6" />
                      <g transform="translate(0 17.5)">
                        <path d="M-4.4 -1.2h8l1.1 2.6c4.6.5 6.3 1.6 6.3 4v1.4h-15.4z" fill="var(--color-ink)" stroke="none" />
                        <path d="M-4.4 5.4h15.4" stroke="var(--color-canvas)" strokeWidth="1.1" opacity="0.7" />
                      </g>
                    </g>
                  </g>
                </g>
              </g>

              <rect x="-2.6" y="27" width="6.4" height="9" rx="2.4" fill="#e2a982" />
              <g className="bl-head">
                <ellipse cx="1.6" cy="20.5" rx="8" ry="8.8" fill="#f0b895" />
                <path d="M9.5 20.8c1 .9 1 2-.2 2.6" fill="none" stroke="#d99d76" strokeWidth="1" />
                <path d="M-6.9 19.6C-8 11.4-2.2 7.6 3.6 7.9c5.6.3 8.4 4 7.7 8.6-1.4-2.8-4.2-4.4-7.6-4.1-3.6.3-6.4 2.5-7 5.9-.3 1.7-.7 3.4-1.7 1.3z" fill="#3b2a20" />
                <path d="M-6.6 17.4c-1.8 3.4-1.4 7.6 1.2 10.2l2.2-2.8c-1.6-2-1.8-4.6-.6-7.2z" fill="#3b2a20" />
                <ellipse cx="0.2" cy="21.6" rx="1.7" ry="2.2" fill="#e2a982" />
                <circle cx="6.4" cy="19.6" r="1.15" fill="#1d1d1d" />
                <path d="M4.6 16.6q2.1-1.2 4.2 0" fill="none" stroke="#3b2a20" strokeWidth="1.1" />
                <path d="M3.4 24.4q2.6 2.3 4.6.1" fill="none" stroke="#a5503f" strokeWidth="1.2" />
              </g>

              <g transform="translate(0 39)">
                <g className="bl-arm-front">
                  <path d="M-3.6 -1.5h7.2l-.9 15.5h-5.4z" fill="#f0b895" stroke="#f0b895" strokeWidth="1.2" />
                  <path d="M-4.6 -2.4h9.2l-.5 8.6h-8.2z" fill="#f2a83b" stroke="#f2a83b" strokeWidth="1.8" />
                  <g transform="translate(0 14)">
                    <g className="bl-fore-front">
                      <circle r="3.7" fill="#f0b895" />
                      <path d="M-3 0h6l-.7 11.5h-4.6z" fill="#f0b895" stroke="#f0b895" strokeWidth="1.2" />
                      <ellipse cx="0.6" cy="13" rx="3.2" ry="3.6" fill="#f0b895" />
                      <g transform="translate(0 14)">
                        <g className="bl-bag">
                          <path d="M-4.5 6V3a2.5 2.5 0 0 1 2.5-2.5h4A2.5 2.5 0 0 1 4.5 3v3" fill="none" stroke="var(--color-ink)" strokeWidth="2.2" />
                          <rect x="-11" y="5.5" width="22" height="16" rx="4" fill="var(--color-brand)" />
                          <rect x="-11" y="11" width="22" height="2.4" fill="var(--color-on-brand)" opacity="0.35" />
                          <rect x="-2.2" y="9.8" width="4.4" height="4.8" rx="1.2" fill="var(--color-on-brand)" />
                        </g>
                      </g>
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
