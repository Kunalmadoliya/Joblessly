import Link from "next/link";
import type { ReactNode } from "react";

export const SUPPORT_EMAIL = "madolliyakunal2005@gmail.com";

/** A plain, readable page for the privacy policy and terms. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-16">
      <Link href="/" className="text-[14px] font-semibold text-muted hover:text-ink">← Joblessly</Link>
      <h1 className="mt-6 text-[clamp(2rem,4vw,2.8rem)] font-semibold tracking-[-0.02em]">{title}</h1>
      <p className="mt-2 text-[14px] text-muted">Last updated {updated}</p>
      <div className="mt-10 space-y-8 text-[16px] leading-7 [&_h2]:mb-3 [&_h2]:text-[20px] [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_li]:mt-1.5 [&_a]:underline [&_a]:underline-offset-4">
        {children}
      </div>
    </main>
  );
}
