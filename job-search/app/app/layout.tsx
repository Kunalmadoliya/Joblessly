import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { BrandLoader } from "@/components/brand-loader";
import { Providers } from "@/components/providers";
import { isAdminEmail } from "@/server/modules/admin/admin.service";
import { getSessionUser } from "@/lib/session";
import { SIDEBAR_COOKIE } from "@/lib/sidebar";

export const instant = false;
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<BrandLoader fullScreen />}>
      <Gate>{children}</Gate>
    </Suspense>
  );
}

async function Gate({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const startCompact = (await cookies()).get(SIDEBAR_COOKIE)?.value === "compact";
  return (
    <Providers>
      <AppShell user={{ name: user.name, email: user.email }} isAdmin={isAdminEmail(user.email)} startCompact={startCompact}>
        {children}
      </AppShell>
    </Providers>
  );
}
