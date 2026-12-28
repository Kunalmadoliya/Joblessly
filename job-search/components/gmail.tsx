"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/client/api";
import { keys, useGmail, type GmailStatus } from "@/lib/client/queries";
import { CONNECT_SCOPES, INBOX_ACCESS } from "@/lib/gmail-scopes";
import { Button, cx } from "./ui";

export function GmailMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path fill="#4285f4" d="M2 6.2v12.3c0 .8.7 1.5 1.5 1.5H7v-8.5L2 6.2z" />
      <path fill="#34a853" d="M17 20h3.5c.8 0 1.5-.7 1.5-1.5V6.2l-5 3.8z" />
      <path fill="#fbbc04" d="M17 5v6.5l5-3.8V6c0-1.9-2.1-3-3.6-1.8z" />
      <path fill="#ea4335" d="M7 11.5V5l5 3.8L17 5v6.5l-5 3.8z" />
      <path fill="#c5221f" d="M2 6v1.7l5 3.8V5L5.6 4.2C4.1 3.1 2 4.1 2 6z" />
    </svg>
  );
}

/** Google brings the user back to the page they started on. */
export function useConnectGmail() {
  const path = usePathname();
  return useMutation({
    mutationFn: async () => {
      const back = `${path}?gmail=back`;
      const res = await authClient.linkSocial({
        provider: "google",
        scopes: CONNECT_SCOPES,
        callbackURL: back,
        errorCallbackURL: back,
        // Without the last one, Google adds back everything this person allowed before.
        additionalParams: { prompt: "select_account consent", include_granted_scopes: "false" },
      });
      if (res.error) throw new Error(res.error.message ?? "Google didn't connect. Try again.");
    },
  });
}

export function useInboxSorting() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => api("/api/inbox/enable", { method: "POST", json: { enabled } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.gmail }),
  });
}

/** Runs once when Google sends the user back: turns on reply sorting if it is allowed, or says what is still missing. */
export function GmailReturn() {
  const params = useSearchParams();
  const path = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const back = params.get("gmail") === "back";
  const started = useRef(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (!back || started.current) return;
    started.current = true;
    void (async () => {
      const g = await api<GmailStatus>("/api/gmail").catch(() => null);
      if (g?.canRead && !g.inboxSyncEnabled) await api("/api/inbox/enable", { method: "POST", json: { enabled: true } }).catch(() => undefined);
      await qc.invalidateQueries({ queryKey: keys.gmail });
      setNote(
        g?.canSend && (g.canRead || !INBOX_ACCESS)
          ? "Gmail is connected."
          : g?.canSend
            ? "You can send, but replies won't show up. Connect again and tick the box that lets Joblessly read mail."
            : `Gmail wasn't connected. Try again and tick ${INBOX_ACCESS ? "both boxes" : "the box that lets Joblessly send email"} on Google's screen.`,
      );
      router.replace(path, { scroll: false });
    })();
  }, [back, path, qc, router]);

  if (!note) return null;
  return (
    <div role="status" className="surface mb-5 flex items-center gap-3 rounded-xl px-4 py-3 text-[14px]">
      <GmailMark className="size-5 shrink-0" />
      <p className="min-w-0 flex-1">{note}</p>
      <button onClick={() => setNote(null)} aria-label="Close" className="grid size-8 shrink-0 place-items-center rounded-lg text-[18px] text-muted hover:text-ink">×</button>
    </div>
  );
}

/** Always in the sidebar, so connecting and disconnecting are never more than one click away. */
export function GmailRow({ compact = false }: { compact?: boolean }) {
  const { data: g } = useGmail();
  const connect = useConnectGmail();
  const [asking, setAsking] = useState(false);
  if (g && !g.googleConfigured) return null;
  const on = g?.canSend === true;
  const act = () => (on ? setAsking(true) : connect.mutate());

  return (
    <>
      {compact ? (
        <button
          onClick={act}
          disabled={!g || connect.isPending}
          title={on ? "Gmail connected. Disconnect" : "Connect Gmail"}
          aria-label={on ? "Disconnect Gmail" : "Connect Gmail"}
          className="tile tile-hover relative mx-auto grid size-10 place-items-center rounded-xl"
        >
          <GmailMark className={cx("size-[18px]", !on && "opacity-50 grayscale")} />
          {on && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-sheet bg-good" />}
        </button>
      ) : (
        <div className="tile flex h-12 items-center gap-2.5 rounded-xl pl-3.5 pr-2 text-[13px]">
          <GmailMark className="size-[18px] shrink-0" />
          <span className="font-medium">Gmail</span>
          {on && <span title="Connected" className="size-1.5 rounded-full bg-good" />}
          {g &&
            (on ? (
              <button onClick={act} className="ml-auto h-8 rounded-lg px-2 text-[12.5px] font-medium text-muted transition-colors hover:text-ink">Disconnect</button>
            ) : (
              <Button size="sm" className="ml-auto" disabled={connect.isPending} onClick={act}>{connect.isPending ? "Opening…" : "Connect"}</Button>
            ))}
        </div>
      )}
      {connect.error && !compact && <p role="alert" className="px-1 text-[12.5px] font-medium">{connect.error.message}</p>}
      {asking && <DisconnectDialog onClose={() => setAsking(false)} />}
    </>
  );
}

export function DisconnectDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [wipe, setWipe] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const disconnect = useMutation({
    mutationFn: () => api("/api/gmail/disconnect", { method: "POST", json: { deleteEmails: wipe } }),
    onSuccess: () => {
      qc.removeQueries({ queryKey: ["inbox"], type: "inactive" });
      for (const queryKey of [["inbox"], keys.gmail, keys.emails, ["email"], ["company"], keys.pipeline]) qc.invalidateQueries({ queryKey });
      dialog.current?.close();
    },
  });

  return createPortal(
    <dialog
      ref={(el) => {
        dialog.current = el;
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      aria-labelledby="disconnect-title"
      className="rise-sm m-auto w-[min(92vw,430px)] rounded-[18px] bg-sheet p-0 text-ink"
    >
      <div className="p-6">
        <h2 id="disconnect-title" className="text-[17px] font-semibold tracking-[-0.01em]">Disconnect Gmail?</h2>
        <p className="mt-1.5 text-[14px] text-muted">{INBOX_ACCESS ? "Joblessly stops reading and sending, and deletes the replies and job alerts it sorted." : "Joblessly stops sending from your Gmail, and Google removes its access."}</p>
        <label className="tile mt-5 flex cursor-pointer items-start gap-3 rounded-xl p-4">
          <input type="checkbox" checked={wipe} onChange={(e) => setWipe(e.target.checked)} className="mt-1 size-4 shrink-0 accent-[var(--color-brand)]" />
          <span>
            <span className="block text-[14px] font-medium">Also delete my drafts and sent emails</span>
            <span className="block text-[13px] text-muted">Only from Joblessly. Your Gmail and your board stay as they are.</span>
          </span>
        </label>
        {disconnect.error && <p role="alert" className="mt-4 text-[13px] font-medium">{disconnect.error.message}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button tone="outline" onClick={() => dialog.current?.close()}>Keep connected</Button>
          <Button className="!bg-[#c93a3a] !text-white hover:!bg-[#b03030]" disabled={disconnect.isPending} onClick={() => disconnect.mutate()}>
            {disconnect.isPending ? "Disconnecting…" : wipe ? "Disconnect and delete" : "Disconnect"}
          </Button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
