"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { signOut } from "@/lib/auth-client";
import { useUsage } from "@/lib/client/queries";
import { CallbackToasts } from "./callback-toasts";
import { EASE_OUT, MotionRoot, PageTransition, SPRING } from "./motion";
import { ShareButton } from "./share";
import { Wordmark, cx } from "./ui";

const icon = (d: ReactNode) => (
  <svg viewBox="0 0 24 24" className="size-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {d}
  </svg>
);

const NAV = [
  { href: "/app", label: "Home", icon: icon(<><path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" /></>) },
  { href: "/app/board", label: "Board", icon: icon(<><rect x="3.5" y="4" width="5" height="16" rx="1.5" /><rect x="9.5" y="4" width="5" height="11" rx="1.5" /><rect x="15.5" y="4" width="5" height="7" rx="1.5" /></>) },
  { href: "/app/inbox", label: "Inbox", icon: icon(<><path d="M3.5 13.5 6 5.5h12l2.5 8V19a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z" /><path d="M3.5 13.5h5l1 2h5l1-2h5" /></>) },
  { href: "/app/settings", label: "Profile", icon: icon(<><circle cx="12" cy="8.5" r="3.5" /><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5" /></>) },
  { href: "/app/billing", label: "Plan", icon: icon(<><rect x="3" y="5.5" width="18" height="13" rx="2.5" /><path d="M3 10h18M7 15h3" /></>) },
  { href: "/app/account", label: "Settings", icon: icon(<><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>) },
];
const ADMIN = { href: "/admin", label: "Admin", icon: icon(<><path d="M12 3.5 19 6v5.5c0 4.2-3 7.6-7 9-4-1.4-7-4.8-7-9V6z" /><path d="m9 12 2 2 4-4" /></>) };

type User = { name: string; email: string };
type Item = (typeof NAV)[number];

export function AppShell({ user, isAdmin, children }: { user: User; isAdmin: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const nav = isAdmin ? [...NAV, ADMIN] : NAV;
  const isActive = (href: string) => (href === "/app" ? path === "/app" || path.startsWith("/app/companies") : path.startsWith(href));

  return (
    <MotionRoot>
      <div className="flex flex-1 lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-svh flex-col border-r border-line bg-rail px-3 pb-4 pt-5 lg:flex">
          <Link href="/app" aria-label="Joblessly, home" className="mb-7 px-3">
            <Wordmark className="text-[19px]" />
          </Link>
          <SideNav items={nav} isActive={isActive} />
          <div className="mt-auto space-y-3">
            <Credits />
            <div className="h-px bg-line" />
            <AccountMenu user={user} placement="up" />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Phones and tablets: a slim bar, and the same pages as tabs on their own row. */}
          <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-xl lg:hidden">
            <div className="flex h-14 items-center gap-3 px-5">
              <Link href="/app" aria-label="Joblessly, home">
                <Wordmark className="text-[18px]" />
              </Link>
              <div className="ml-auto flex items-center gap-2">
                <CreditsChip />
                <MobileMenu items={nav} isActive={isActive} user={user} />
              </div>
            </div>
          </header>
          <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-5 pb-16 pt-6 md:px-8 lg:px-10 lg:pt-10">
            <PageTransition>{children}</PageTransition>
          </main>
        </div>
        <CallbackToasts />
      </div>
    </MotionRoot>
  );
}

/** The page list in the rail. A soft highlight glides to the page you're on. */
function SideNav({ items, isActive, pillId = "side-pill" }: { items: Item[]; isActive: (href: string) => boolean; pillId?: string }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {items.map((n) => {
        const active = isActive(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "relative isolate flex h-10 items-center gap-3 rounded-[12px] px-3 text-[14px] font-medium transition-colors duration-150",
              active ? "text-ink" : "text-muted hover:bg-paper hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={pillId}
                className="absolute inset-0 -z-10 rounded-[12px] border border-line bg-sheet shadow-[0_1px_2px_rgb(16_32_52/0.06)]"
                transition={SPRING}
              />
            )}
            <span className={cx("transition-colors", active && "text-brand")}>{n.icon}</span>
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Phones and tablets: a menu button that slides in the same pages, credits and account as the rail. */
function MobileMenu({ items, isActive, user }: { items: Item[]; isActive: (href: string) => boolean; user: User }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const panel = useRef<HTMLDivElement>(null);

  // Close when the page changes.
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

  // The header's backdrop blur would trap a fixed drawer inside it, so the drawer renders into <body>.
  const mounted = useSyncExternalStore(() => () => undefined, () => true, () => false);

  return (
    <>
      <button
        aria-label="Open menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="grid size-9 place-items-center rounded-full text-ink ring-1 ring-line transition-colors hover:bg-paper"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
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
              className="absolute inset-y-0 left-0 flex w-[min(82vw,300px)] flex-col border-r border-line bg-rail px-3 pb-[calc(env(safe-area-inset-bottom)+1rem)] pt-4 shadow-[24px_0_48px_-24px_rgb(16_32_52/0.35)]"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ duration: 0.28, ease: EASE_OUT }}
            >
              <div className="mb-6 flex items-center justify-between px-3">
                <Wordmark className="text-[18px]" />
                <button aria-label="Close menu" onClick={() => setOpen(false)} className="grid size-9 place-items-center rounded-full text-muted transition-colors hover:bg-paper hover:text-ink">
                  <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                    <path d="M6 6l12 12M18 6 6 18" />
                  </svg>
                </button>
              </div>
              <SideNav items={items} isActive={isActive} pillId="drawer-pill" />
              <div className="mt-auto space-y-3">
                <Credits />
                <div className="h-px bg-line" />
                <AccountMenu user={user} placement="up" />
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
  return { left: Math.max(0, site.limit - site.used), limit: site.limit };
}

/** Company searches left: the credit people run out of first. */
function Credits() {
  const s = useSearchesLeft();
  if (!s) return <div className="h-[86px] rounded-[14px] bg-paper" />;
  const out = s.left === 0;
  return (
    <Link href="/app/billing" className="block rounded-[14px] border border-line bg-sheet p-3.5 transition-colors hover:border-line-strong">
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-medium">Company searches</span>
        <span className="tabular text-[13px] text-muted">
          <span className={cx("font-semibold", out ? "text-brand" : "text-ink")}>{s.left}</span> / {s.limit}
        </span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-paper">
        <motion.div
          className="h-full origin-left rounded-full bg-brand"
          initial={{ scaleX: 0 }}
          animate={{ scaleX: s.limit ? s.left / s.limit : 0 }}
          transition={{ duration: 0.8, ease: EASE_OUT }}
        />
      </div>
      {out && <p className="mt-2 text-[12px] text-muted">None left. See plans</p>}
    </Link>
  );
}

function CreditsChip() {
  const s = useSearchesLeft();
  if (!s) return null;
  return (
    <Link href="/app/billing" className="tabular flex h-8 items-center gap-1.5 rounded-full bg-paper px-3 text-[12px] font-medium text-muted transition-colors hover:text-ink">
      <span aria-hidden className={cx("size-1.5 rounded-full", s.left === 0 ? "bg-line-strong" : "bg-brand")} />
      {s.left === 0 ? "No searches left" : <>{s.left}<span className="hidden min-[380px]:inline"> search{s.left === 1 ? "" : "es"}</span> left</>}
    </Link>
  );
}

/** Who you're signed in as; opens Profile, Plan, Invite and Sign out. */
function AccountMenu({ user, placement }: { user: User; placement: "up" | "down" }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const initial = (user.name.trim()[0] ?? user.email[0] ?? "?").toUpperCase();
  const up = placement === "up";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Element;
      // The invite dialog opens from this menu; clicks inside it aren't "outside".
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

  const item = "flex h-9 w-full items-center rounded-[10px] px-3 text-left text-[14px] font-medium text-ink transition-colors hover:bg-paper";
  const avatar = <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-tint text-[13px] font-semibold text-brand">{initial}</span>;

  return (
    <div ref={root} className="relative">
      <button
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Account: ${user.email}`}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          "flex items-center rounded-full transition-colors",
          up ? "w-full gap-3 rounded-[12px] p-2 text-left hover:bg-paper" : "ring-1 ring-line hover:ring-line-strong",
          up && open && "bg-paper",
        )}
      >
        {avatar}
        {up && (
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{user.name}</span>
            <span className="block truncate text-[12px] text-muted">{user.email}</span>
          </span>
        )}
      </button>
      {/* Stays mounted while closed, so the invite dialog it opens isn't torn down with it. */}
      <motion.div
        id={panelId}
        initial={false}
        animate={open ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.97, y: up ? 4 : -4 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
        style={{ transformOrigin: up ? "bottom left" : "top right" }}
        inert={!open}
        className={cx(
          "absolute z-40 w-64 rounded-[16px] border border-line bg-sheet p-1.5 shadow-[0_18px_40px_-16px_rgb(16_32_52/0.28)]",
          up ? "bottom-full left-0 mb-2" : "right-0 top-11",
          !open && "pointer-events-none",
        )}
      >
        {!up && (
          <>
            <div className="px-3 pb-2.5 pt-2">
              <p className="truncate text-[14px] font-medium">{user.name}</p>
              <p className="truncate text-[13px] text-muted">{user.email}</p>
            </div>
            <div className="my-1 h-px bg-line" />
          </>
        )}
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
