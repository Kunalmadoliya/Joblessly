"use client";

import { INBOX_ACCESS } from "@/lib/gmail-scopes";
import { GmailMark, useConnectGmail, useInboxSorting } from "./gmail";
import { Button, TextLink } from "./ui";
import { VerifiedBadge } from "./verified-badge";

/** `inbox` is set where the page needs to read mail, not just send it. */
export function GmailPrompt({ inbox, canRead, canSend }: { inbox: boolean; canRead: boolean; canSend: boolean }) {
  const connect = useConnectGmail();
  const sorting = useInboxSorting();
  const busy = connect.isPending || sorting.isPending;
  return (
    <div className="grid place-items-center px-6 py-16 text-center lg:col-span-2">
      <div className="max-w-[340px]">
        <span className="chip mx-auto grid size-14 place-items-center rounded-2xl"><GmailMark className="size-7" /></span>
        <h2 className="mt-5 text-[17px] font-semibold tracking-[-0.01em]">{canRead ? "Reply sorting is off" : canSend ? "Let Joblessly read replies" : "Connect your Gmail"}</h2>
        <p className="mt-1.5 text-[14px] text-muted">
          {!inbox && !canSend ? <VerifiedBadge /> : !INBOX_ACCESS || !inbox ? "Send from your own address." : canRead ? "Turn it on to see company replies here." : "See company replies here."}
        </p>
        <Button className="mt-5 !h-11 !px-6" disabled={busy} onClick={() => (canRead ? sorting.mutate(true) : connect.mutate(inbox))}>
          {busy ? "One moment…" : canRead ? "Turn on" : canSend ? "Allow inbox access" : "Connect Gmail"}
        </Button>
        {INBOX_ACCESS && inbox && (
          <p className="mt-4 text-[12.5px] text-muted">
            We read recent mail, and OpenAI helps sort it. <TextLink href="/privacy">Privacy policy</TextLink>
          </p>
        )}
      </div>
    </div>
  );
}
