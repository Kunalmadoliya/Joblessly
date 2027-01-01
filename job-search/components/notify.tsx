"use client";

import Link from "next/link";
import { toast, Toaster } from "sonner";
import { errorText, type ErrorText } from "@/lib/client/error-text";

const READ_MS = 7_000;
/** Longer when there is something to press. Hovering pauses it. */
const ACT_MS = 14_000;

/** Shows why something failed, near the top of the screen. The same message twice stays one pop-up. */
export function notifyError(err: unknown) {
  const text = errorText(err);
  toast.custom((id) => <ErrorCard text={text} close={() => toast.dismiss(id)} />, { id: `${text.title}:${text.detail}`, duration: text.action ? ACT_MS : READ_MS });
}

export function ErrorMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <path d="M10 5.5v5.2M10 14.2v.1" />
    </svg>
  );
}

function ErrorCard({ text, close }: { text: ErrorText; close: () => void }) {
  return (
    <div role="alert" className="flex w-full items-start gap-3 rounded-2xl border border-line bg-sheet p-4 text-ink shadow-[0_12px_32px_-12px_rgb(16_24_40/0.22)] sm:w-[400px]">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-rose text-[#a63a50] dark:text-[#f0a5b2]">
        <ErrorMark className="size-5" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[14.5px] font-medium">{text.title}</p>
        <p className="mt-0.5 text-[13.5px] leading-snug text-muted [overflow-wrap:anywhere]">{text.detail}</p>
        {text.action && (
          <Link href={text.action.href} onClick={close} className="mt-2.5 inline-flex h-8 items-center rounded-lg bg-brand-tint px-3 text-[13px] font-medium text-brand-soft">
            {text.action.label}
          </Link>
        )}
      </div>
      <button onClick={close} aria-label="Close" className="-mr-1 -mt-1 grid size-8 shrink-0 place-items-center rounded-lg text-muted transition-colors hover:bg-ink/[0.05] hover:text-ink">
        <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="m4 4 8 8M12 4l-8 8" /></svg>
      </button>
    </div>
  );
}

export const AppToaster = () => <Toaster position="top-center" gap={10} visibleToasts={3} style={{ "--width": "400px", fontFamily: "inherit" } as React.CSSProperties} />;
