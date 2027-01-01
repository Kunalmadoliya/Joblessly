import { AuthForm } from "@/components/auth-form";

import { pageMeta } from "@/lib/page-meta";

export const metadata = pageMeta({
  path: "/sign-in",
  title: "Log in",
  description: "Log in to Joblessly to find HR emails and phone numbers, write to companies from your Gmail and keep track of every company.",
});
export default function Page() {
  return <AuthForm mode="sign-in" />;
}
