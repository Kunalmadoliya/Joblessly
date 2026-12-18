"use client";

import { useRouter } from "next/navigation";
import { signOut, useSession } from "@/lib/auth-client";
import { GmailPanel } from "./settings";
import { ShareButton } from "./share";
import { ThemeToggle } from "./theme-toggle";
import { Button, PageHeader, Panel, TextLink } from "./ui";

/** Settings: how the app looks, what Gmail may do, and your account. */
export function AccountSettings() {
  const router = useRouter();
  const user = useSession().data?.user;

  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" />
      <div className="flex flex-col gap-4">
        <Panel title="Appearance" aside={<ThemeToggle showLabels />}>
          <p className="text-[13px] text-muted">System matches your device.</p>
        </Panel>

        <GmailPanel />

        <Panel title="Account">
          <dl className="divide-y divide-line border-y border-line text-[14px]">
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted">Name</dt>
              <dd className="truncate font-medium">{user?.name ?? "…"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted">Email</dt>
              <dd className="truncate font-medium">{user?.email ?? "…"}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <dt className="text-muted">Plan</dt>
              <dd><TextLink href="/app/billing">See plan and credits</TextLink></dd>
            </div>
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <ShareButton label="Invite a friend" tone="outline" />
            <Button
              tone="ghost"
              onClick={async () => {
                await signOut();
                router.push("/");
              }}
            >
              Sign out
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}
