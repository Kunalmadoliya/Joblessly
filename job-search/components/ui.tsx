import Link from "next/link";
import type {ComponentProps, ReactNode} from "react";

export const cx = (...c: (string | false | null | undefined)[]) =>
  c.filter(Boolean).join(" ");

type Tone = "solid" | "outline" | "ghost" | "inverse";
type Size = "sm" | "md" | "lg";
const tones: Record<Tone, string> = {
  solid: "bg-brand text-on-brand hover:bg-brand-soft disabled:bg-line-strong",
  outline: "chip disabled:text-muted disabled:opacity-70",
  ghost: "text-ink hover:bg-ink/[0.05] disabled:text-muted",
  inverse: "bg-ink text-sheet hover:bg-ink-soft disabled:bg-line-strong",
};
const sizes: Record<Size, string> = {
  // Taller on phones and tablets, so a thumb hits them.
  sm: "h-8 px-3.5 text-[13px] max-lg:h-10",
  md: "h-10 px-4.5 text-[14px] max-lg:h-11",
  lg: "h-13 px-7 text-[15px]",
};
const base =
  "inline-flex items-center justify-center gap-2 rounded-[10px] font-medium whitespace-nowrap transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 select-none";

export function Button({
  tone = "solid",
  size = "md",
  className,
  ...p
}: ComponentProps<"button"> & {tone?: Tone; size?: Size}) {
  return (
    <button className={cx(base, tones[tone], sizes[size], className)} {...p} />
  );
}
export function ButtonLink({
  tone = "solid",
  size = "md",
  className,
  ...p
}: ComponentProps<typeof Link> & {tone?: Tone; size?: Size}) {
  return (
    <Link className={cx(base, tones[tone], sizes[size], className)} {...p} />
  );
}

export function AnchorButton({
  tone = "solid",
  size = "md",
  className,
  ...p
}: ComponentProps<"a"> & {tone?: Tone; size?: Size}) {
  return (
    <a
      className={cx(base, "tabular", tones[tone], sizes[size], className)}
      {...p}
    />
  );
}

export type CardVariant = "plain" | "soft" | "inverse" | "dashed";
const cards: Record<CardVariant, string> = {
  plain: "surface",
  soft: "tile",
  inverse: "bg-brand-tint text-ink",
  dashed: "border border-dashed border-line-strong",
};

export function Card({
  variant = "plain",
  className,
  ...p
}: ComponentProps<"section"> & {variant?: CardVariant}) {
  return (
    <section className={cx("rounded-card", cards[variant], className)} {...p} />
  );
}

export type BadgeVariant = "solid" | "outline" | "soft" | "dashed" | "strike";
const badges: Record<BadgeVariant, string> = {
  solid: "bg-brand-tint text-brand-soft",
  outline: "chip text-ink",
  soft: "chip text-ink-soft",
  dashed: "border border-dashed border-line-strong text-muted",
  strike: "border border-line text-muted line-through",
};
export function Badge({
  variant = "outline",
  children,
  className,
}: {
  variant?: BadgeVariant;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex h-6 items-center rounded-md px-2.5 text-[12px] font-medium whitespace-nowrap",
        badges[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

export const STATUS_UI = {
  to_call: {label: "To call", badge: "dashed", gloss: "gloss-sky"},
  called: {label: "Called", badge: "outline", gloss: "gloss-violet"},
  awaiting: {label: "Awaiting", badge: "soft", gloss: "gloss-sun"},
  selected: {label: "Selected", badge: "solid", gloss: "gloss-mint"},
  rejected: {label: "Rejected", badge: "strike", gloss: "gloss-slate"},
} as const satisfies Record<
  string,
  {label: string; badge: BadgeVariant; gloss: string}
>;

export function Label({
  children,
  htmlFor,
}: {
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block text-[13px] font-medium text-ink"
    >
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-xl border border-line bg-sheet px-4 h-11 text-[15px] text-ink placeholder:text-muted/70 outline-none transition-[border-color,box-shadow] hover:border-line-strong focus:border-brand focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-brand)_16%,transparent)]";
export const textareaCls =
  "w-full rounded-xl border border-line bg-sheet px-4 py-3 text-[15px] text-ink placeholder:text-muted/70 outline-none transition-[border-color,box-shadow] hover:border-line-strong focus:border-brand focus:shadow-[0_0_0_4px_color-mix(in_srgb,var(--color-brand)_16%,transparent)]";

export function FieldError({children}: {children?: ReactNode}) {
  if (!children) return null;
  return (
    <p
      className="mt-2 flex items-start gap-2 text-[13px] font-medium text-ink-soft"
      role="alert"
    >
      <span
        aria-hidden
        className="mt-px grid size-4 shrink-0 place-items-center rounded-full bg-rose text-[11px] font-semibold leading-none text-[#a63a50] dark:text-[#f0a5b2]"
      >
        !
      </span>
      <span>{children}</span>
    </p>
  );
}

export function Logo({className}: {className?: string}) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <path
        d="M11.5 9V6.8A2.8 2.8 0 0 1 14.3 4h3.4a2.8 2.8 0 0 1 2.8 2.8V9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <rect
        x="2.5"
        y="8.5"
        width="27"
        height="20"
        rx="6"
        fill="var(--logo-body, var(--color-brand))"
      />
      <circle
        cx="16"
        cy="16"
        r="3.6"
        fill="var(--logo-person, var(--color-on-brand))"
      />
      <path
        d="M9.6 26.2c.6-3.6 3.2-5.6 6.4-5.6s5.8 2 6.4 5.6"
        fill="var(--logo-person, var(--color-on-brand))"
      />
    </svg>
  );
}

export function Wordmark({className}: {className?: string}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-[0.3em] font-display font-bold tracking-[-0.04em] text-current",
        className,
      )}
    >
      <Logo className="size-[1.25em] shrink-0" />
      Joblessly
    </span>
  );
}

export function Kicker({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p className={cx("text-[14px] font-semibold text-muted", className)}>
      {children}
    </p>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  wideActions = false,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** On phones, give the buttons their own row and share its width. */
  wideActions?: boolean;
  className?: string;
}) {
  return (
    <header
      className={cx(
        "mb-7 flex flex-wrap items-end justify-between gap-x-6 gap-y-4 max-sm:mb-5",
        className,
      )}
    >
      <div className="min-w-0">
        <h1 className="font-display text-[26px] font-semibold leading-tight tracking-[-0.03em] text-balance">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-[62ch] text-[14px] text-muted">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className={cx("flex flex-wrap items-center gap-2", wideActions && "max-sm:w-full max-sm:flex-nowrap max-sm:*:flex-1")}>{actions}</div>
      )}
    </header>
  );
}

export function Panel({
  title,
  description,
  aside,
  tone = "plain",
  className,
  children,
  ...p
}: Omit<ComponentProps<"section">, "title"> & {
  title?: ReactNode;
  description?: ReactNode;
  aside?: ReactNode;
  tone?: "plain" | "soft";
}) {
  return (
    <section
      className={cx(
        "rounded-card p-6 max-sm:p-4 md:p-7",
        tone === "plain" ? "surface" : "tile",
        className,
      )}
      {...p}
    >
      {(title || aside) && (
        <div className="mb-5 flex items-center justify-between gap-3 max-sm:mb-4">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
                {title}
              </h2>
            )}
            {description && (
              <p className="mt-1 text-[14px] text-muted">{description}</p>
            )}
          </div>
          {aside && <div className="shrink-0 text-[13px]">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Empty({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return <p className={cx("text-[14px] text-muted", className)}>{children}</p>;
}

export function ChipLink({
  className,
  children,
  ...p
}: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cx(
        "chip inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3.5 text-[12.5px] font-medium max-lg:h-10",
        className,
      )}
      {...p}
    >
      <svg
        viewBox="0 0 24 24"
        className="size-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M7 17 17 7M8 7h9v9" />
      </svg>
      {children}
    </Link>
  );
}

export function TextLink({className, ...p}: ComponentProps<typeof Link>) {
  return (
    <Link
      className={cx(
        "font-medium text-brand underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current",
        className,
      )}
      {...p}
    />
  );
}

const AVATAR = ["gloss-sky", "gloss-violet", "gloss-mint", "gloss-sun"];
export function CompanyAvatar({name, className}: {name: string; className?: string}) {
  const letter = name.trim()[0]?.toUpperCase() ?? "?";
  return (
    <span
      aria-hidden
      className={cx(
        "gloss grid size-9 shrink-0 place-items-center rounded-[10px] text-[14px] font-semibold",
        AVATAR[letter.charCodeAt(0) % AVATAR.length],
        className,
      )}
    >
      {letter}
    </span>
  );
}
