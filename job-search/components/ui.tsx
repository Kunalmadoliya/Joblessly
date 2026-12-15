import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

type Tone = "solid" | "outline" | "ghost" | "inverse";
type Size = "md" | "lg";
const tones: Record<Tone, string> = {
  solid: "bg-brand text-on-brand hover:bg-brand-soft disabled:bg-line-strong",
  outline: "border border-ink text-ink hover:bg-ink hover:text-sheet disabled:border-line disabled:text-muted disabled:hover:bg-transparent",
  ghost: "text-ink hover:bg-paper disabled:text-muted",
  inverse: "bg-ink text-sheet hover:bg-ink-soft disabled:bg-line-strong",
};
const sizes: Record<Size, string> = { md: "h-10 px-5 text-[14px]", lg: "h-14 px-8 text-[16px]" };
const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold whitespace-nowrap transition-[background-color,color,transform] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100 select-none";

export function Button({ tone = "solid", size = "md", className, ...p }: ComponentProps<"button"> & { tone?: Tone; size?: Size }) {
  return <button className={cx(base, tones[tone], sizes[size], className)} {...p} />;
}
export function ButtonLink({ tone = "solid", size = "md", className, ...p }: ComponentProps<typeof Link> & { tone?: Tone; size?: Size }) {
  return <Link className={cx(base, tones[tone], sizes[size], className)} {...p} />;
}

export type CardVariant = "plain" | "soft" | "inverse" | "dashed";
const cards: Record<CardVariant, string> = {
  plain: "bg-sheet border border-line shadow-[0_1px_0_rgb(22_19_58/0.04)]",
  soft: "bg-paper",
  inverse: "on-color bg-sun",
  dashed: "border border-dashed border-line-strong",
};

export function Card({ variant = "plain", className, ...p }: ComponentProps<"section"> & { variant?: CardVariant }) {
  return <section className={cx("rounded-card", cards[variant], className)} {...p} />;
}

export type BadgeVariant = "solid" | "outline" | "soft" | "dashed" | "strike";
const badges: Record<BadgeVariant, string> = {
  solid: "bg-brand text-on-brand",
  outline: "border border-ink text-ink",
  soft: "bg-paper text-ink",
  dashed: "border border-dashed border-line-strong text-muted",
  strike: "border border-line text-muted line-through",
};
export function Badge({ variant = "outline", children, className }: { variant?: BadgeVariant; children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold whitespace-nowrap", badges[variant], className)}>
      {children}
    </span>
  );
}

export const STATUS_UI = {
  to_call: { label: "To call", badge: "dashed" },
  called: { label: "Called", badge: "outline" },
  awaiting: { label: "Awaiting", badge: "soft" },
  selected: { label: "Selected", badge: "solid" },
  rejected: { label: "Rejected", badge: "strike" },
} as const satisfies Record<string, { label: string; badge: BadgeVariant }>;

export function Label({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-semibold text-ink">
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-field border border-line bg-sheet px-4 h-11 text-[15px] text-ink placeholder:text-muted/70 outline-none transition-[border-color,box-shadow] focus:border-ink focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-brand)_18%,transparent)]";
export const textareaCls =
  "w-full rounded-field border border-line bg-sheet px-4 py-3 text-[15px] text-ink placeholder:text-muted/70 outline-none transition-[border-color,box-shadow] focus:border-ink focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-brand)_18%,transparent)]";

export function FieldError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return (
    <p className="mt-1.5 text-[13px] font-semibold text-ink" role="alert">
      <span aria-hidden>! </span>
      {children}
    </p>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path d="M11.5 9V6.8A2.8 2.8 0 0 1 14.3 4h3.4a2.8 2.8 0 0 1 2.8 2.8V9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="2.5" y="8.5" width="27" height="20" rx="6" fill="var(--logo-body, var(--color-brand))" />
      <circle cx="16" cy="16" r="3.6" fill="var(--logo-person, var(--color-on-brand))" />
      <path d="M9.6 26.2c.6-3.6 3.2-5.6 6.4-5.6s5.8 2 6.4 5.6" fill="var(--logo-person, var(--color-on-brand))" />
    </svg>
  );
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-[0.28em] font-display font-extrabold tracking-[-0.05em] text-current", className)}>
      <Logo className="size-[1.25em] shrink-0" />
      Joblessly
    </span>
  );
}

export function Kicker({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("text-[14px] font-semibold text-muted", className)}>{children}</p>;
}
