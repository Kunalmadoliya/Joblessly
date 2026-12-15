"use client";

import Link from "next/link";
import { useCallbackAction } from "@/lib/client/queries";
import { formatPhone } from "./format";
import { useToasts } from "./providers";

export function CallbackToasts() {
  const { toasts, dismiss } = useToasts();
  const act = useCallbackAction();
  if (!toasts.length) return null;
  return (
    <div className="fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:w-[380px]" role="region" aria-label="Call-back reminders">
      {toasts.map((t) => (
        <div key={t.callbackId} role="alert" className="rise rounded-card bg-ink p-5 text-sheet shadow-[0_20px_50px_-12px_rgb(0_0_0/0.45)]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-[#a3a3a3]">Call-back, attempt {t.attempt + 1}</p>
              <Link href={`/app/companies/${t.companyId}`} className="mt-0.5 block truncate text-[18px] font-semibold hover:underline" onClick={() => dismiss(t.callbackId)}>
                Call {t.companyName} again
              </Link>
              {t.note && <p className="mt-1 line-clamp-2 text-[13.5px] text-[#cfcfcf]">{t.note}</p>}
            </div>
            <button className="-mr-2 -mt-1 grid size-8 shrink-0 place-items-center rounded-full text-[18px] hover:bg-[#1f1f1f]" aria-label="Close reminder" onClick={() => dismiss(t.callbackId)}>
              ×
            </button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {t.phone && (
              <a
                href={`tel:${t.phone}`}
                className="tabular flex h-10 items-center rounded-full bg-sheet px-4 text-[14px] font-semibold text-ink"
                onClick={() => {
                  act.mutate({ id: t.callbackId, action: "done" });
                  dismiss(t.callbackId);
                }}
              >
                Call {formatPhone(t.phone)}
              </a>
            )}
            <button
              className="h-10 rounded-full border border-[#444] px-4 text-[14px] font-semibold hover:border-sheet"
              onClick={() => {
                act.mutate({ id: t.callbackId, action: "snooze", inMinutes: 30 });
                dismiss(t.callbackId);
              }}
            >
              In 30 min
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
