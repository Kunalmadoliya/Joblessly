"use client";

import { LayoutGroup, motion, MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import { useId, type ReactNode } from "react";
import { METER_LABEL, type Meter as MeterId } from "@/lib/billing/plans";
import { cx } from "./ui";

// Motion for the signed-in app. It answers what the person did (switching a tab, moving a
// card, opening a page) and stays quiet otherwise. MotionConfig turns movement off for
// people who ask their device for reduced motion.

export const EASE_OUT = [0.23, 1, 0.32, 1] as const;
export const SPRING = { type: "spring", stiffness: 520, damping: 42, mass: 0.9 } as const;

export function MotionRoot({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}

/** Each page settles in once when you open it. */
export function PageTransition({ children }: { children: ReactNode }) {
  const path = usePathname();
  return (
    <motion.div key={path} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.32, ease: EASE_OUT }}>
      {children}
    </motion.div>
  );
}

/** Choices in a row, with a pill that slides to the one picked. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  role = "radiogroup",
  className,
  itemClassName,
  activeClassName = "text-ink",
  pillClassName = "chip",
}: {
  options: readonly { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  role?: "radiogroup" | "tablist";
  className?: string;
  itemClassName?: string;
  activeClassName?: string;
  pillClassName?: string;
}) {
  const id = useId();
  const itemRole = role === "tablist" ? "tab" : "radio";
  return (
    <LayoutGroup id={id}>
      <div role={role} aria-label={label} className={cx("flex gap-1", className)}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role={itemRole}
              aria-checked={itemRole === "radio" ? on : undefined}
              aria-selected={itemRole === "tab" ? on : undefined}
              onClick={() => onChange(o.value)}
              className={cx(
                "relative isolate flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-[8px] px-4 text-[14px] font-semibold transition-colors duration-150",
                on ? activeClassName : "text-muted hover:text-ink",
                itemClassName,
              )}
            >
              {on && <motion.span layoutId="pill" className={cx("absolute inset-0 -z-10 rounded-[8px]", pillClassName)} transition={SPRING} />}
              {o.label}
            </button>
          );
        })}
      </div>
    </LayoutGroup>
  );
}

/** How much of one credit is left, what it pays for, and a bar that eases to its new length. */
export function CreditMeter({ meter, used, limit, unlimited = false, compact = false }: { meter: MeterId; used: number; limit: number; unlimited?: boolean; compact?: boolean }) {
  const left = Math.max(0, limit - used);
  const share = unlimited ? 1 : limit > 0 ? left / limit : 0;
  const label = METER_LABEL[meter];
  const out = !unlimited && left === 0;
  return (
    <div>
      {compact ? (
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-[14px] font-semibold">{label.title}</p>
          <p className={cx("tabular text-[14px]", out ? "font-semibold text-brand" : "text-ink")}>
            {unlimited ? "Unlimited" : <>{left} <span className="font-normal text-muted">of {limit}</span></>}
          </p>
        </div>
      ) : (
        <>
          <p className="tabular">
            {unlimited ? (
              <span className="display text-[44px]">Unlimited</span>
            ) : (
              <>
                <span className={cx("display text-[44px]", out && "text-brand")}>{left}</span>
                <span className="text-[15px] text-muted"> of {limit} left</span>
              </>
            )}
          </p>
          <p className="mt-1 text-[14px] font-semibold">{label.title}</p>
        </>
      )}
      <div
        className="well mt-2.5 h-2 overflow-hidden rounded-full"
        role="meter"
        aria-label={`${label.title} left`}
        aria-valuemin={0}
        aria-valuemax={unlimited ? 1 : limit}
        aria-valuenow={unlimited ? 1 : left}
        aria-valuetext={unlimited ? "Unlimited" : undefined}
      >
        <motion.div
          className={cx("gloss h-full origin-left rounded-full", out ? "gloss-slate" : "gloss-sky")}
          initial={{ scaleX: 0 }}
          animate={{ scaleX: share }}
          transition={{ duration: 0.7, ease: EASE_OUT }}
        />
      </div>
      {!compact && <p className="mt-2 text-[13px] leading-snug text-muted">{label.hint}</p>}
    </div>
  );
}
