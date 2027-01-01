import { AuthForm } from "@/components/auth-form";

import { pageMeta } from "@/lib/page-meta";

export const metadata = pageMeta({
  path: "/sign-up",
  title: "Create a free account",
  description: "Start free with 10 company searches. Find HR emails and phone numbers, and email companies from your Gmail. No card needed.",
});
export default function Page() {
  return <AuthForm mode="sign-up" />;
}
