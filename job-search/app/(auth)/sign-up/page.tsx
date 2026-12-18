import { AuthForm } from "@/components/auth-form";

import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Create a free account",
  description: "Start free with 10 company searches. Find HR emails and phone numbers, and email companies from your Gmail. No card needed.",
  alternates: { canonical: "/sign-up" },
};
export default function Page() {
  return <AuthForm mode="sign-up" />;
}
