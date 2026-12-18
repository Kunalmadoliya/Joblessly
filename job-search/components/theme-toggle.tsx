"use client";

import { useSyncExternalStore } from "react";
import type { ThemeMode } from "@/lib/theme";
import { cx } from "./ui";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function applyMode(mode: ThemeMode) {
  try {
    localStorage.setItem("theme", mode);
  } catch {}
  const root = document.documentElement;
  root.classList.toggle("dark", mode === "dark" || (mode === "system" && matchMedia(DARK_QUERY).matches));
  root.dataset.theme = mode;
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const query = matchMedia(DARK_QUERY);
  const follow = () => {
    if (read() === "system") document.documentElement.classList.toggle("dark", query.matches);
  };
  query.addEventListener("change", follow);
  return () => {
    observer.disconnect();
    query.removeEventListener("change", follow);
  };
}
// Light until someone picks otherwise.
const read = () => (document.documentElement.dataset.theme as ThemeMode | undefined) ?? "light";

/**
 * Swap the theme in one go: every colour changes at once (no element easing on its own),
 * and where the browser can, the whole page crossfades from the old look to the new one.
 */
function choose(mode: ThemeMode) {
  const root = document.documentElement;
  const apply = () => {
    root.classList.add("theme-switching");
    applyMode(mode);
  };
  const done = () => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
  const willBeDark = mode === "dark" || (mode === "system" && matchMedia(DARK_QUERY).matches);
  const changes = willBeDark !== root.classList.contains("dark");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!changes || !document.startViewTransition || reduce) {
    apply();
    return done();
  }
  document.startViewTransition(apply).finished.finally(done);
}

const OPTIONS: { mode: ThemeMode; label: string; icon: React.ReactNode }[] = [
  {
    mode: "system",
    label: "System",
    icon: (
      <>
        <rect x="3" y="4" width="18" height="12" rx="2" />
        <path d="M8 20h8M12 16v4" />
      </>
    ),
  },
  {
    mode: "light",
    label: "Light",
    icon: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </>
    ),
  },
  { mode: "dark", label: "Dark", icon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /> },
];

export function ThemeToggle({ className, showLabels }: { className?: string; showLabels?: boolean }) {
  const current = useSyncExternalStore(subscribe, read, () => "light" as ThemeMode);
  return (
    <div role="radiogroup" aria-label="Theme" className={cx("inline-flex shrink-0 items-center gap-0.5 rounded-[10px] border border-line bg-paper p-1", className)}>
      {OPTIONS.map((o) => {
        const on = current === o.mode;
        return (
          <button
            key={o.mode}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={o.label}
            title={o.mode === "system" ? "Match my device" : o.label}
            onClick={() => choose(o.mode)}
            className={cx(
              "flex h-8 items-center gap-1.5 rounded-[8px] text-[13px] font-semibold transition-[background-color,color,box-shadow] duration-150",
              showLabels ? "px-3" : "w-8 justify-center",
              on ? "bg-sheet text-ink shadow-[0_1px_3px_rgb(16_32_52/0.18)]" : "text-muted hover:text-ink",
            )}
          >
            <svg viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {o.icon}
            </svg>
            {showLabels && o.label}
          </button>
        );
      })}
    </div>
  );
}
