"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { signOut } from "@/lib/auth-client";
import { api } from "@/lib/client/api";
import { Button, Label, inputCls } from "./ui";

export function DeleteAccount() {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button onClick={() => setAsking(true)} className="ml-auto h-10 max-sm:col-span-2 max-sm:ml-0 max-sm:h-11 px-2 text-[13.5px] font-medium text-muted underline-offset-4 hover:text-ink hover:underline">Delete account</button>
      {asking && <DeleteDialog onClose={() => setAsking(false)} />}
    </>
  );
}

function DeleteDialog({ onClose }: { onClose: () => void }) {
  const [word, setWord] = useState("");
  const router = useRouter();
  const qc = useQueryClient();
  const dialog = useRef<HTMLDialogElement>(null);
  const remove = useMutation({
    meta: { inline: true },
    mutationFn: () => api("/api/v1/account", { method: "DELETE", json: { confirm: "DELETE" } }),
    onSuccess: async () => {
      // The account is already gone, so this only clears the cookie.
      await signOut().catch(() => undefined);
      qc.clear();
      router.push("/");
    },
  });
  const busy = remove.isPending || remove.isSuccess;

  return createPortal(
    <dialog
      ref={(el) => {
        dialog.current = el;
        if (el && !el.open) el.showModal();
      }}
      onClose={onClose}
      onCancel={(e) => busy && e.preventDefault()}
      aria-labelledby="delete-title"
      className="rise-sm m-auto w-[min(92vw,430px)] rounded-[18px] bg-sheet p-0 text-ink"
    >
      <form
        className="p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (word === "DELETE" && !busy) remove.mutate();
        }}
      >
        <h2 id="delete-title" className="text-[17px] font-semibold tracking-[-0.01em]">Delete your account?</h2>
        <p className="mt-1.5 text-[14px] text-muted">Your profile, resume, board and emails in Joblessly are deleted, any plan ends, and Gmail is disconnected. This can&rsquo;t be undone.</p>
        <div className="mt-5">
          <Label htmlFor="delete-word">Type DELETE to confirm</Label>
          <input id="delete-word" autoFocus autoComplete="off" spellCheck={false} className={inputCls} value={word} onChange={(e) => setWord(e.target.value)} />
        </div>
        {remove.error && <p role="alert" className="mt-4 text-[13px] font-medium">{remove.error.message}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button type="button" tone="outline" disabled={busy} onClick={() => dialog.current?.close()}>Keep account</Button>
          <Button type="submit" className="!bg-[#c93a3a] !text-white hover:!bg-[#b03030]" disabled={word !== "DELETE" || busy}>{busy ? "Deleting…" : "Delete account"}</Button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
