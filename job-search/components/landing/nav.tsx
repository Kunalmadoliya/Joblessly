"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/ui";

const LINKS = [
  ["How it works", "/#how"],
  ["Features", "/#features"],
  ["Pricing", "/pricing"],
  ["Guides", "/guides"],
  ["FAQ", "/#faq"],
] as const;

/** Full width and bare at the top of the page; a compact floating bar once you scroll. */
export function LandingNav() {
  const [compact, setCompact] = useState(false);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setCompact(!e.isIntersecting));
    if (top.current) io.observe(top.current);
    return () => io.disconnect();
  }, []);

  return (
    <>
      <div ref={top} aria-hidden className="absolute top-0 h-6 w-px" />
      <div className="sticky top-3 z-30 px-3">
        <header className="ld-nav" data-compact={compact || undefined}>
          <Link href="/" aria-label="Joblessly home">
            <Wordmark className="text-[20px] sm:text-[22px]" />
          </Link>
          <nav className="hidden items-center gap-1 text-[16px] md:flex" aria-label="Main">
            {LINKS.map(([label, href]) => (
              <Link key={href} href={href} className="rounded-full px-3.5 py-2 text-muted transition-colors hover:text-ink">
                {label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <Link href="/sign-in" className="whitespace-nowrap rounded-full px-2.5 py-2 text-[15px] text-muted transition-colors hover:text-ink sm:px-4 sm:text-[16px]">
              Log in
            </Link>
            <Link href="/sign-up" className="flex h-11 items-center whitespace-nowrap rounded-full bg-brand px-4 text-[15px] sm:px-5 sm:text-[16px] font-medium text-on-brand transition-[background-color,transform] duration-150 hover:bg-brand-soft active:scale-[0.97]">
              Sign up
            </Link>
          </div>
        </header>
      </div>
    </>
  );
}
