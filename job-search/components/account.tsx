"use client";

import { useRouter } from "next/navigation";
import { signOut, useSession } from "@/lib/auth-client";
import { AutopilotPanel } from "./autopilot";
import { GmailPanel } from "./settings";
import { ShareButton } from "./share";
import { ThemeToggle } from "./theme-toggle";
import { Button, PageHeader, Panel, TextLink } from "./ui";

/** Settings: how the app looks, what Gmail may do, and your account. */
export function AccountSettings() {
  const router = useRouter();
  const user = useSession().data?.user;

  return (
    <div>
      <PageHeader title="Settings" />
      {/* Gmail first: nothing gets sent until it's connected. */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2">
        <div className="min-w-0 [&>*]:h-full">
          <GmailPanel />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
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
        <Panel title="Appearance" description="Light by default. System matches your device.">
          <ThemeToggle showLabels />
        </Panel>

        </div>
      </div>
      {/* Shown only when Gmail sync is switched on for the app. */}
      <div className="mt-5">
        <AutopilotPanel />
      </div>
    </div>
  );
}
