"use client";

import { useRef, useState } from "react";
import { SITE } from "@/lib/site";
import { Button, cx } from "./ui";

export function ShareButton({ label = "Share Joblessly", tone = "outline", className }: { label?: string; tone?: "outline" | "inverse" | "ghost" | "solid"; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const url = SITE.url;
  const text = SITE.shareText;
  const enc = encodeURIComponent;
  const targets = [
    { name: "WhatsApp", href: `https://wa.me/?text=${enc(`${text} ${url}`)}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
    { name: "X", href: `https://x.com/intent/post?text=${enc(text)}&url=${enc(url)}` },
    { name: "Telegram", href: `https://t.me/share/url?url=${enc(url)}&text=${enc(text)}` },
    { name: "Email", href: `mailto:?subject=${enc("Try Joblessly")}&body=${enc(`${text} ${url}`)}` },
  ];

  async function open() {
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: SITE.name, text, url }).catch(() => undefined);
      return;
    }
    setCopied(false);
    dialog.current?.showModal();
  }

  return (
    <>
      <Button tone={tone} onClick={open} className={className}>
        {label}
      </Button>
      <dialog
        ref={dialog}
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="rise m-auto w-[min(92vw,460px)] rounded-card bg-sheet p-0 text-ink"
        aria-labelledby="share-title"
      >
        <div className="p-7">
          <div className="flex items-start justify-between gap-4">
            <h2 id="share-title" className="display text-[32px]">
              Know someone job hunting?
            </h2>
            <button className="-mr-2 -mt-1 grid size-9 place-items-center rounded-full text-[20px] hover:bg-paper" onClick={() => dialog.current?.close()} aria-label="Close">
              ×
            </button>
          </div>
          <p className="mt-3 text-[15px] text-muted">Send them Joblessly. It&rsquo;s free to start.</p>

          <div className="mt-6 overflow-hidden rounded-[16px] border border-line">
            <div className="flex aspect-[1200/630] flex-col justify-between bg-ink p-5 text-sheet">
              <span className="font-display text-[15px] font-extrabold tracking-[-0.04em]">Joblessly</span>
              <span className="display text-[34px]">
                Stop applying.
                <br />
                <span className="bg-sheet px-1.5 text-ink">Start calling.</span>
              </span>
            </div>
            <p className="truncate px-4 py-2.5 text-[13px] text-muted">{url.replace(/^https?:\/\//, "")}</p>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-5">
            {targets.map((t) => (
              <a key={t.name} href={t.href} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center rounded-full border border-line text-[13px] font-semibold hover:border-ink">
                {t.name}
              </a>
            ))}
          </div>
          <button
            className={cx("mt-3 flex h-12 w-full items-center justify-between rounded-full border px-5 text-[14px] font-semibold transition-colors", copied ? "border-ink bg-ink text-sheet" : "border-line hover:border-ink")}
            onClick={async () => {
              await navigator.clipboard.writeText(url);
              setCopied(true);
            }}
          >
            <span className="truncate">{url.replace(/^https?:\/\//, "")}</span>
            <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
          </button>
        </div>
      </dialog>
    </>
  );
}
