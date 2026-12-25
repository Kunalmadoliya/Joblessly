import { AuthForm } from "@/components/auth-form";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign in",
  alternates: { canonical: "/sign-in" },
  robots: { index: false, follow: true },
};
export default function Page() {
  return <AuthForm mode="sign-in" />;
}
