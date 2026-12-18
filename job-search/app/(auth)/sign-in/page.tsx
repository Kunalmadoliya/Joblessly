import { AuthForm } from "@/components/auth-form";

import type { Metadata } from "next";

// Sign-in has nothing for search engines; sign-up is the page to land on.
export const metadata: Metadata = {
  title: "Sign in",
  alternates: { canonical: "/sign-in" },
  robots: { index: false, follow: true },
};
export default function Page() {
  return <AuthForm mode="sign-in" />;
}
