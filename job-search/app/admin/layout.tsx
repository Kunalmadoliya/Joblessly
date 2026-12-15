import type { Metadata } from "next";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Providers } from "@/components/providers";
import { Wordmark } from "@/components/ui";
import { isAdminEmail } from "@/lib/admin";
import { getSessionUser } from "@/lib/session";

export const instant = false;
export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="display flex flex-1 items-center justify-center text-[40px] text-line-strong">Admin</div>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in?next=/admin");
  if (!isAdminEmail(user.email)) notFound();
  return (
    <Providers>
      <div className="flex flex-1 flex-col">
        <header className="border-b border-line bg-sheet">
          <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
            <div className="flex items-center gap-3">
              <Wordmark className="text-[22px]" />
              <span className="rounded-full border border-rim px-2.5 py-0.5 text-[12px] font-semibold">Admin</span>
            </div>
            <div className="flex items-center gap-3">
              <ThemeToggle />
              <Link href="/app" className="text-[14px] font-semibold text-muted hover:text-ink">Back to app</Link>
            </div>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-5 py-10">{children}</main>
      </div>
    </Providers>
  );
}
