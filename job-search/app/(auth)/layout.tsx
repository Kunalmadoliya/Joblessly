import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Wordmark } from "@/components/ui";

export const metadata: Metadata = { robots: { index: true, follow: true } };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid flex-1 md:grid-cols-[1.1fr_1fr]">
      <aside className="hidden flex-col justify-between bg-ink p-10 text-sheet md:flex">
        <Link href="/" aria-label="Joblessly home">
          <Wordmark className="text-[26px]" />
        </Link>
        <div>
          <p className="display text-[clamp(3rem,6vw,6rem)]">
            Stop applying.
            <br />
            Start calling.
          </p>
          <p className="mt-6 max-w-sm text-[16px] text-[#a3a3a3]">For freshers, students, freelancers and anyone switching careers.</p>
        </div>
        <p className="text-[13px] text-[#6b6b6b]">10 emails a day free. No card needed.</p>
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
