"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { signOut } from "@/lib/auth-client";
import { useUsage } from "@/lib/client/queries";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";
import { CallbackToasts } from "./callback-toasts";
import { GmailReturn, GmailRow } from "./gmail";
import { EASE_OUT, MotionRoot, PageTransition, SPRING } from "./motion";
import { ShareButton } from "./share";
import { Logo, Wordmark, cx } from "./ui";

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);

const NAV = [
  { href: "/app", label: "Home", icon: icon(<><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" /></>) },
  { href: "/app/companies", label: "Companies", icon: icon(<path d="M4.5 20V6.5L13 4v16M13 9.5l6.5 2V20M3 20h18M7.5 9.5h2M7.5 13h2M7.5 16.5h2M16 14h.5M16 17h.5" />) },
  { href: "/app/board", label: "Board", icon: icon(<><rect x="3.5" y="4" width="5" height="16" rx="1.5" /><rect x="9.5" y="4" width="5" height="11" rx="1.5" /><rect x="15.5" y="4" width="5" height="7" rx="1.5" /></>) },
  { href: "/app/emails", label: "Emails", icon: icon(<><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4.5 7.5 7.5 6 7.5-6" /></>) },
  ...(INBOX_ACCESS ? [{ href: "/app/alerts", label: "Job Alert Autopilot", icon: icon(<><rect x="3.5" y="7.5" width="17" height="12" rx="2.5" /><path d="M9 7.5V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v1.5M12.8 10l-2.3 3.6h3L11.2 17" /></>) }] : []),
  { href: "/app/settings", label: "Profile", icon: icon(<><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></>) },
  { href: "/app/billing", label: "Plan", icon: icon(<><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="M3 10h18M7 15h3" /></>) },
  { href: "/app/account", label: "Settings", icon: icon(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>) },
];
const ADMIN = [
  { href: "/app/directory", label: "Directory", icon: icon(<><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /><path d="M8.5 11h5M11 8.5v5" /></>) },
  { href: "/admin", label: "Admin", icon: icon(<><path d="M12 3.5 19 6v5.5c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6z" /><path d="m9 12 2 2 4-4" /></>) },
];
const MORE = icon(<path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="2.8" />);

type User = { name: string; email: string };
type Item = (typeof NAV)[number];



export function AppShell({ user, isAdmin, startCompact, children }: { user: User; isAdmin: boolean; startCompact: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const [compact, setCompact] = useState(startCompact);
  const toggle = () => {
    // A cookie, so the server draws the right width and nothing jumps on load.
    document.cookie = `${SIDEBAR_COOKIE}=${compact ? "open" : "compact"}; path=/app; max-age=31536000; samesite=lax`;
    setCompact(!compact);
  };
  const nav = isAdmin ? [...NAV, ...ADMIN] : NAV;
  const isActive = (href: string) => (href === "/app" ? path === "/app" : path.startsWith(href));

  return (
    <MotionRoot>
      <div className={cx("app-canvas flex flex-1 lg:grid lg:transition-[grid-template-columns] lg:duration-200 lg:ease-[var(--ease-out)] motion-reduce:transition-none", compact ? "lg:grid-cols-[80px_minmax(0,1fr)]" : "lg:grid-cols-[252px_minmax(0,1fr)]")}>
        <aside className="sticky top-0 hidden h-svh p-3 pr-0 lg:block">
          <div className="surface flex h-full flex-col rounded-2xl px-3 pb-3 pt-4">
            <div className={cx("mb-5 flex items-center", compact ? "flex-col gap-2" : "justify-between pl-3")}>
              <Link href="/app" aria-label="Joblessly, home" className="grid h-9 place-items-center">
                {compact ? <Logo className="size-6" /> : <Wordmark className="text-[18px]" />}
              </Link>
              <button onClick={toggle} aria-expanded={!compact} aria-label={compact ? "Show sidebar" : "Hide sidebar"} title={compact ? "Show sidebar" : "Hide sidebar"} className="grid size-9 place-items-center rounded-[10px] text-muted transition-colors hover:bg-ink/[0.05] hover:text-ink">
                {icon(<><rect x="3.5" y="4.5" width="17" height="15" rx="3" /><path d="M9 4.5v15" /></>)}
              </button>
            </div>
            <SideNav items={nav} isActive={isActive} compact={compact} />
            <div className="mt-auto space-y-2.5">
              <GmailRow compact={compact} />
              {!compact && <Credits />}
              <AccountMenu user={user} compact={compact} />
            </div>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-line/70 bg-canvas/75 backdrop-blur-xl lg:hidden">
            <div className="flex h-14 items-center gap-3 px-4 md:px-8">
              <Link href="/app" aria-label="Joblessly, home">
                <Wordmark className="text-[18px]" />
              </Link>
              <div className="ml-auto flex items-center gap-2">
                <CreditsChip />
              </div>
            </div>
          </header>
          <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+6rem)] pt-5 md:px-8 lg:pb-8 lg:pt-8">
            <GmailReturn />
            <PageTransition>{children}</PageTransition>
          </main>
        </div>
        <TabBar items={nav} isActive={isActive} user={user} />
        <CallbackToasts />
      </div>
    </MotionRoot>
  );
}

/** Shorter names, so five tabs fit on a small phone. */
const TAB_LABEL: Record<string, string> = { "/app/alerts": "Alerts" };
const TABS = ["/app", "/app/board", "/app/emails", "/app/alerts"];

/** Phones: the pages people use daily, and everything else behind More. */
function TabBar({ items, isActive, user }: { items: Item[]; isActive: (href: string) => boolean; user: User }) {
  const main = items.filter((n) => TABS.includes(n.href));
  const rest = items.filter((n) => !TABS.includes(n.href));
  const tab = "flex min-h-13 min-w-0 flex-col items-center justify-center gap-1 text-[12px] leading-none font-medium transition-colors active:opacity-60 [&_svg]:size-[22px]";
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid auto-cols-fr grid-flow-col border-t border-line bg-sheet px-1 pb-[calc(env(safe-area-inset-bottom)+0.25rem)] pt-1 lg:hidden">
      {main.map((n) => (
        <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined} className={cx(tab, isActive(n.href) ? "text-brand" : "text-muted")}>
          {n.icon}
          {TAB_LABEL[n.href] ?? n.label}
        </Link>
      ))}
      <MobileMenu items={rest} isActive={isActive} user={user} className={cx(tab, main.some((n) => isActive(n.href)) ? "text-muted" : "text-brand")} />
    </nav>
  );
}

function SideNav({ items, isActive, compact = false, pillId = "side-pill" }: { items: Item[]; isActive: (href: string) => boolean; compact?: boolean; pillId?: string }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {items.map((n) => {
        const active = isActive(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            title={compact ? n.label : undefined}
            className={cx(
              compact && "justify-center",
              "group relative isolate flex h-10 items-center gap-3 rounded-[10px] px-3 text-[14px] font-medium transition-colors duration-150",
              active ? "text-ink" : "text-muted hover:bg-ink/[0.04] hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                className="chip-on absolute inset-0 -z-10 rounded-[10px]"
                transition={SPRING}
              />
            )}
            <span className={cx("transition-colors", active && "text-brand")}>{n.icon}</span>
            <span className={cx(compact && "sr-only")}>{n.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function MobileMenu({ items, isActive, user, className }: { items: Item[]; isActive: (href: string) => boolean; user: User; className: string }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const router = useRouter();
  const panel = useRef<HTMLDivElement>(null);

  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.querySelector<HTMLElement>("a,button")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  const mounted = useSyncExternalStore(() => () => undefined, () => true, () => false);

  return (
    <>
      <button
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={className}
      >
        {MORE}
        More
      </button>
      {mounted && createPortal(
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-[rgb(13_16_19/0.45)]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              ref={panel}
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
              className="absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-[22px] bg-sheet px-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-4 sm:mx-auto sm:max-w-[520px]"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ duration: 0.28, ease: EASE_OUT }}
            >
              <div className="flex items-center gap-3 pb-3">
                <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-tint text-[15px] font-semibold text-brand-soft">{(user.name.trim()[0] ?? user.email[0] ?? "?").toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-medium">{user.name}</span>
                  <span className="block truncate text-[13px] text-muted">{user.email}</span>
                </span>
                <button aria-label="Close menu" onClick={() => setOpen(false)} className="grid size-11 shrink-0 place-items-center rounded-full bg-paper text-muted">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
              <nav aria-label="More pages" className="divide-y divide-line border-y border-line">
                {items.map((n) => (
                  <Link key={n.href} href={n.href} aria-current={isActive(n.href) ? "page" : undefined} onClick={() => setOpen(false)} className={cx("flex h-13 items-center gap-3.5 px-1 text-[15.5px] font-medium active:opacity-60", isActive(n.href) && "text-brand")}>
                    <span className={cx(!isActive(n.href) && "text-muted")}>{n.icon}</span>
                    {n.label}
                    <svg viewBox="0 0 24 24" className="ml-auto size-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
                  </Link>
                ))}
              </nav>
              <div className="mt-4 space-y-3">
                <GmailRow />
                <Credits />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <ShareButton label="Invite a friend" tone="outline" className="!h-11" />
                <button
                  className="h-11 rounded-[10px] text-[14px] font-medium text-muted active:bg-paper"
                  onClick={async () => {
                    await signOut();
                    router.push("/");
                  }}
                >
                  Sign out
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>,
      document.body,
      )}
    </>
  );
}

function useSearchesLeft() {
  const site = useUsage().data?.meters.site;
  if (!site) return null;
  return { left: Math.max(0, site.limit - site.used), limit: site.limit, unlimited: site.unlimited === true };
}

function Credits() {
  const s = useSearchesLeft();
  if (!s) return <div className="tile h-[101px] rounded-xl" />;
  const out = !s.unlimited && s.left === 0;
  return (
    <Link href="/app/billing" className="tile block rounded-xl p-4">
      {/* The name and the numbers get a line each: "150 of 150" doesn't fit beside the name in the sidebar. */}
      <p className="text-[13px] leading-5 text-muted">Company searches</p>
      <p className="tabular mt-0.5 flex items-baseline justify-between gap-2 leading-7">
        <span className={cx("text-[18px] font-semibold tracking-[-0.01em]", out ? "text-brand" : "text-ink")}>{s.unlimited ? "Unlimited" : `${s.left} left`}</span>
        {!s.unlimited && <span className="text-[13px] text-muted">{out ? "See plans" : `of ${s.limit}`}</span>}
      </p>
      <div className="well mt-2.5 h-1.5 overflow-hidden rounded-full">
        <motion.div
          className="gloss gloss-sky h-full origin-left rounded-full"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: s.unlimited ? 1 : s.limit ? s.left / s.limit : 0 }}
          transition={{ duration: 0.8, ease: EASE_OUT }}
        />
      </div>
    </Link>
  );
}

function CreditsChip() {
  const s = useSearchesLeft();
  if (!s) return null;
  return (
    <Link href="/app/billing" className="chip tabular flex h-10 items-center gap-1.5 rounded-[10px] px-3.5 text-[12px] font-medium text-muted hover:text-ink">
      <span aria-hidden className={cx("size-1.5 rounded-full", !s.unlimited && s.left === 0 ? "bg-line-strong" : "bg-brand")} />
      {s.unlimited ? "Unlimited searches" : s.left === 0 ? "No searches left" : <>{s.left}<span className="hidden min-[380px]:inline"> search{s.left === 1 ? "" : "es"}</span> left</>}
    </Link>
  );
}

function AccountMenu({ user, compact = false }: { user: User; compact?: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const initial = (user.name.trim()[0] ?? user.email[0] ?? "?").toUpperCase();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      if (!root.current?.contains(t) && !t.closest("dialog")) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item = "flex h-9 w-full items-center rounded-[12px] px-3 text-left text-[14px] font-medium text-ink transition-colors hover:bg-ink/[0.05]";
  const avatar = <span className="grid size-9 bg-brand-tint text-brand-soft shrink-0 place-items-center rounded-full text-[13px] font-semibold">{initial}</span>;

  return (
    <div ref={root} className="relative">
      <button
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Account: ${user.email}`}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          "flex w-full items-center gap-3 rounded-[10px] p-1.5 text-left transition-colors hover:bg-ink/[0.04]",
          compact ? "justify-center" : "pr-3",
          open && "chip-on",
        )}
      >
        {avatar}
        {!compact && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{user.name}</span>
            <span className="block truncate text-[12px] text-muted">{user.email}</span>
          </span>
        )}
      </button>
      <motion.div
        id={panelId}
        initial={false}
        animate={open ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
        style={{ transformOrigin: "bottom left" }}
        inert={!open}
        className={cx(
          "surface absolute bottom-full left-0 z-40 mb-2 w-56 rounded-xl p-1.5",
          !open && "pointer-events-none",
        )}
      >
        <Link href="/app/settings" className={item} onClick={() => setOpen(false)}>Profile</Link>
        <Link href="/app/billing" className={item} onClick={() => setOpen(false)}>Plan and credits</Link>
        <Link href="/app/account" className={item} onClick={() => setOpen(false)}>Settings</Link>
        <ShareButton label="Invite a friend" tone="ghost" className="!h-9 !w-full !justify-start !rounded-[10px] !px-3 text-[14px]" />
        <div className="my-1 h-px bg-line" />
        <button
          className={cx(item, "text-muted hover:text-ink")}
          onClick={async () => {
            await signOut();
            router.push("/");
          }}
        >
          Sign out
        </button>
      </motion.div>
    </div>
  );
}
