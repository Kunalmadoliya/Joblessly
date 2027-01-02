"use client";

import Link from "next/link";
import { useSession } from "@/lib/auth-client";

const solid = "flex h-11 items-center whitespace-nowrap rounded-full bg-brand px-4 text-[15px] sm:px-5 sm:text-[16px] font-medium text-on-brand transition-[background-color,transform] duration-150 hover:bg-brand-soft active:scale-[0.97]";

/** The public pages are static, so whether someone is signed in is only known in the browser. */
export function NavAuthLinks() {
  const signedIn = Boolean(useSession().data?.user);
  if (signedIn) return <Link href="/app" className={solid}>Dashboard</Link>;
  return (
    <>
      <Link href="/sign-in" className="whitespace-nowrap rounded-full px-2.5 py-2 text-[15px] text-muted transition-colors hover:text-ink sm:px-4 sm:text-[16px]">
        Log in
      </Link>
      <Link href="/sign-up" className={solid}>Sign up</Link>
    </>
  );
}

export function FooterAuthLink() {
  const signedIn = Boolean(useSession().data?.user);
  return (
    <Link href={signedIn ? "/app" : "/sign-in"} className="transition-colors hover:text-ink">
      {signedIn ? "Dashboard" : "Log in"}
    </Link>
  );
}
