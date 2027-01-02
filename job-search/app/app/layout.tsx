import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { BrandLoader } from "@/components/brand-loader";
import { Providers, type Seed } from "@/components/providers";
import { keys } from "@/lib/client/keys";
import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { isAdminEmail } from "@/server/modules/admin/admin.service";
import { usage } from "@/server/modules/billing/billing.service";
import { listCallbacks } from "@/server/modules/callbacks/callbacks.service";
import { listRecentSearches } from "@/server/modules/companies/companies.service";
import { gmailStatus } from "@/server/modules/gmail/gmail.service";
import { listInbox } from "@/server/modules/inbox/inbox.repository";
import { listPipeline } from "@/server/modules/pipeline/pipeline.service";
import { getProfile } from "@/server/modules/profile/profile.service";
import { recentEvents } from "@/server/realtime/publish";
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

/**
 * What Home and the sidebar need, loaded while the page is on its way instead of by ten requests after it arrives.
 * If one part fails, the browser asks for it again as usual.
 */
async function firstData(userId: string): Promise<Seed> {
  const parts: [readonly string[], Promise<unknown>][] = [
    [keys.usage, usage(userId)],
    [keys.gmail, gmailStatus(userId)],
    [keys.profile, getProfile(userId)],
    [keys.pipeline, listPipeline(userId)],
    [keys.callbacks, listCallbacks(userId)],
    [keys.jobs, listRecentSearches(userId)],
    [keys.feed, recentEvents(userId)],
    ...(INBOX_ACCESS ? [[keys.inbox("replies"), listInbox(userId, "replies")] as [readonly string[], Promise<unknown>]] : []),
  ];
  const done = await Promise.allSettled(parts.map(([, load]) => load));
  // As JSON, so dates reach the page as the same strings the API sends.
  return done.flatMap((r, i) => (r.status === "fulfilled" ? [[parts[i][0], JSON.parse(JSON.stringify(r.value))] as Seed[number]] : []));
}

async function Gate({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const [startCompact, seed] = await Promise.all([cookies().then((c) => c.get(SIDEBAR_COOKIE)?.value === "compact"), firstData(user.id)]);
  const shown = { name: user.name, email: user.email };
  return (
    <Providers user={shown} seed={seed}>
      <AppShell user={shown} isAdmin={isAdminEmail(user.email)} startCompact={startCompact}>
        {children}
      </AppShell>
    </Providers>
  );
}
