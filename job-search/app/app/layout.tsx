import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { Providers } from "@/components/providers";
import { isAdminEmail } from "@/server/modules/admin/admin.service";
import { getSessionUser } from "@/lib/session";

export const instant = false;
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="display flex flex-1 items-center justify-center text-[40px] text-line-strong">Joblessly</div>}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  return (
    <Providers>
      <AppShell user={{ name: user.name, email: user.email }} isAdmin={isAdminEmail(user.email)}>
        {children}
      </AppShell>
    </Providers>
  );
}
