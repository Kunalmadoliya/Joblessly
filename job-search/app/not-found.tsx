import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink, Wordmark } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

// Next sends this file with every page, so it stays small and has no client code of its own.
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <Link href="/" aria-label="Joblessly home">
        <Wordmark className="text-[24px]" />
      </Link>
      <h1 className="mt-8 font-display text-[28px] font-medium leading-tight">This page doesn&rsquo;t exist</h1>
      <p className="mt-2 text-[16px] text-muted">The link may be old, or the address has a typo.</p>
      <div className="mt-6 flex gap-2">
        <ButtonLink href="/">Go to home</ButtonLink>
        <ButtonLink href="/pricing" tone="outline">See pricing</ButtonLink>
      </div>
    </main>
  );
}
