"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";
import { useUsage } from "@/lib/client/queries";
import { CallbackToasts } from "./callback-toasts";
import { ShareButton } from "./share";
import { Wordmark, cx } from "./ui";

const NAV = [
  { href: "/app", label: "Home" },
  { href: "/app/board", label: "Board" },
  { href: "/app/inbox", label: "Inbox" },
  { href: "/app/settings", label: "Profile" },
  { href: "/app/billing", label: "Credits" },
];

export function AppShell({ user, isAdmin, children }: { user: { name: string; email: string }; isAdmin: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const usage = useUsage();
  const site = usage.data?.meters.site;
  const left = site ? Math.max(0, site.limit - site.used) : null;
  const nav = isAdmin ? [...NAV, { href: "/admin", label: "Admin" }] : NAV;

  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-sheet/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-5 gap-y-2 px-5 py-3 md:h-16 md:flex-nowrap md:py-0">
          <Link href="/app" aria-label="Joblessly, today">
            <Wordmark className="text-[22px]" />
          </Link>
          <nav className="order-last -mx-1 flex basis-full gap-0.5 overflow-x-auto text-[14px] md:order-none md:flex-1 md:basis-auto" aria-label="Main">
            {nav.map((n) => {
              const active = n.href === "/app" ? path === "/app" : path.startsWith(n.href);
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={cx("whitespace-nowrap rounded-full px-3.5 py-1.5 font-semibold transition-colors", active ? "bg-brand text-on-brand" : "text-muted hover:text-ink")}
                >
                  {n.label}
                </Link>
              );
            })}
          </nav>
          {left !== null && (
            <Link href="/app/billing" className="tabular hidden h-8 items-center rounded-full border border-line px-3 text-[13px] font-semibold hover:border-ink lg:flex">
              {left} search{left === 1 ? "" : "es"} left
            </Link>
          )}
          <ShareButton label="Invite" tone="ghost" className="hidden h-8 px-3 text-[13px] md:inline-flex" />
          <button
            className="ml-auto shrink-0 text-[13px] font-semibold text-muted hover:text-ink md:ml-0"
            title={user.email}
            onClick={async () => {
              await signOut();
              router.push("/");
            }}
          >
            Sign out
          </button>
        </div>
      </header>
      <main className="mx-auto w-full min-w-0 max-w-7xl flex-1 px-5 py-10">{children}</main>
      <CallbackToasts />
    </div>
  );
}
