import { AuthForm } from "@/components/auth-form";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Log in",
  description: "Log in to Joblessly to find HR emails and phone numbers, write to companies from your Gmail and keep track of every company.",
  alternates: { canonical: "/sign-in" },
};
export default function Page() {
  return <AuthForm mode="sign-in" />;
}
