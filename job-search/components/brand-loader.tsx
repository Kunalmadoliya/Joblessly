import "./brand-loader.css";
import { LoaderScene } from "./loader-scene";
import { cx } from "./ui";

/** Someone with the Joblessly bag climbs a staircase that never ends. */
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
      <div className="flex w-full flex-col items-center px-4">
        <div className="loader-scene w-full max-w-[420px]"><LoaderScene /></div>
        <p className="font-display text-[22px] font-bold tracking-[-0.04em] text-ink sm:text-[26px]">Joblessly</p>
      </div>
    </div>
  );
}
