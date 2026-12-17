"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { signOut } from "@/lib/auth-client";
import { useUsage } from "@/lib/client/queries";
import { CallbackToasts } from "./callback-toasts";
import { EASE_OUT, MotionRoot, PageTransition, SPRING } from "./motion";
import { ShareButton } from "./share";
import { Wordmark, cx } from "./ui";

const NAV = [
  { href: "/app", label: "Home" },
  { href: "/app/board", label: "Board" },
  { href: "/app/inbox", label: "Inbox" },
  { href: "/app/settings", label: "Profile" },
  { href: "/app/billing", label: "Plan" },
];

type User = { name: string; email: string };

export function AppShell({ user, isAdmin, children }: { user: User; isAdmin: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const nav = isAdmin ? [...NAV, { href: "/admin", label: "Admin" }] : NAV;
  const isActive = (href: string) => (href === "/app" ? path === "/app" || path.startsWith("/app/companies") : path.startsWith(href));

  return (
    <MotionRoot>
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/80 backdrop-blur-xl">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5">
            <Link href="/app" aria-label="Joblessly, home" className="shrink-0">
              <Wordmark className="text-[19px]" />
            </Link>
            <NavTrack items={nav} isActive={isActive} className="hidden md:flex" />
            <div className="ml-auto flex items-center gap-3">
              <Credits />
              <AccountMenu user={user} />
            </div>
          </div>
          {/* Phones: the same track, on its own row so every tab fits. */}
          <div className="overflow-x-auto px-5 pb-3 md:hidden">
            <NavTrack items={nav} isActive={isActive} className="flex w-max" id="mobile" />
          </div>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-5 pb-16 pt-8 md:pt-10">
          <PageTransition>{children}</PageTransition>
        </main>
        <CallbackToasts />
      </div>
    </MotionRoot>
  );
}

/** The page tabs, in one quiet track. A white pill slides to the page you're on. */
function NavTrack({ items, isActive, className, id = "desktop" }: { items: { href: string; label: string }[]; isActive: (href: string) => boolean; className?: string; id?: string }) {
  return (
    <nav aria-label="Main" className={cx("items-center gap-0.5 rounded-full bg-paper p-1", className)}>
      {items.map((n) => {
        const active = isActive(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "relative isolate flex h-8 items-center whitespace-nowrap rounded-full px-3.5 text-[14px] font-semibold transition-colors duration-150",
              active ? "text-ink" : "text-muted hover:text-ink",
            )}
          >
            {active && (
              <motion.span
                layoutId={`nav-pill-${id}`}
                className="absolute inset-0 -z-10 rounded-full bg-sheet shadow-[0_1px_2px_rgb(28_25_23/0.08),0_0_0_1px_rgb(28_25_23/0.05)]"
                transition={SPRING}
              />
            )}
            {n.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** Company searches left: the credit people run out of first. Links to the plan page. */
function Credits() {
  const site = useUsage().data?.meters.site;
  if (!site) return null;
  const left = Math.max(0, site.limit - site.used);
  return (
    <Link
      href="/app/billing"
      className={cx(
        "tabular hidden items-center gap-2 text-[13px] font-semibold transition-colors sm:flex",
        left === 0 ? "text-brand" : "text-muted hover:text-ink",
      )}
    >
      <span aria-hidden className={cx("size-1.5 rounded-full", left === 0 ? "bg-brand" : "bg-brand/70")} />
      {left === 0 ? "No searches left" : `${left} search${left === 1 ? "" : "es"} left`}
    </Link>
  );
}

/** Your initial; opens who you're signed in as, Invite and Sign out. */
function AccountMenu({ user }: { user: User }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const initial = (user.name.trim()[0] ?? user.email[0] ?? "?").toUpperCase();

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

  const item = "flex h-9 w-full items-center rounded-[10px] px-3 text-left text-[14px] font-semibold text-ink transition-colors hover:bg-paper";

  return (
    <div ref={root} className="relative">
      <button
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Account: ${user.email}`}
        onClick={() => setOpen((o) => !o)}
        className={cx(
          "grid size-9 place-items-center rounded-full bg-paper text-[14px] font-bold text-ink ring-1 transition-[box-shadow,background-color] duration-150 hover:bg-line",
          open ? "ring-ink/30" : "ring-line",
        )}
      >
        {initial}
      </button>
      {/* Stays mounted while closed, so the invite dialog it opens isn't torn down with it. */}
      <motion.div
        id={panelId}
        initial={false}
        animate={open ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.96, y: -4 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
        style={{ transformOrigin: "top right" }}
        inert={!open}
        className={cx(
          "absolute right-0 top-12 w-64 rounded-[18px] border border-line bg-sheet p-1.5 shadow-[0_18px_40px_-14px_rgb(28_25_23/0.28)]",
          !open && "pointer-events-none",
        )}
      >
        <div className="px-3 pb-2.5 pt-2">
          <p className="truncate text-[14px] font-semibold">{user.name}</p>
          <p className="truncate text-[13px] text-muted">{user.email}</p>
        </div>
        <div className="my-1 h-px bg-line" />
        <Link href="/app/settings" className={item} onClick={() => setOpen(false)}>Profile and Gmail</Link>
        <Link href="/app/billing" className={item} onClick={() => setOpen(false)}>Plan and credits</Link>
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
