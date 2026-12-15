import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Wordmark } from "@/components/ui";

export const metadata: Metadata = { robots: { index: true, follow: true } };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative grid flex-1 md:grid-cols-[1.1fr_1fr]">
      <ThemeToggle className="absolute right-5 top-5" />
      <aside className="hidden flex-col justify-between border-r border-line bg-paper p-10 md:flex">
        <Link href="/" aria-label="Joblessly home">
          <Wordmark className="text-[26px]" />
        </Link>
        <div>
          <p className="display text-[clamp(3rem,6vw,6rem)]">
            <span className="sr-only">AI took your first job?</span>
            <span aria-hidden className="block">AI took your</span>
            <span aria-hidden className="rotator">
              <span>
                {["first job?", "internship?", "placement?", "interview?", "first job?"].map((w, i) => (
                  <span key={i}>{w}</span>
                ))}
              </span>
            </span>
          </p>
          <p className="mt-6 text-[22px] font-semibold">Stop applying. Start calling.</p>
          <p className="mt-2 max-w-sm text-[16px] text-veil">For freshers, students, freelancers and anyone switching careers.</p>
        </div>
        <p className="text-[13px] text-veil">10 emails a day free. No card needed.</p>
      </aside>
      <div className="flex flex-col items-center justify-center px-5 py-12">
        <Link href="/" aria-label="Joblessly home" className="mb-10 md:hidden">
          <Wordmark className="text-[28px]" />
        </Link>
        <div className="w-full max-w-sm">
          <Suspense>{children}</Suspense>
        </div>
      </div>
    </div>
  );
}
