"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { SITE } from "@/lib/site";
import { Button, Wordmark, cx } from "./ui";

export function ShareButton({ label = "Share Joblessly", tone = "outline", className }: { label?: string; tone?: "outline" | "inverse" | "ghost" | "solid"; className?: string }) {
  const [open, setOpen] = useState(false);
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

  async function start() {
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      await navigator.share({ title: SITE.name, text, url }).catch(() => undefined);
      return;
    }
    setCopied(false);
    setOpen(true);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement("textarea");
      input.value = url;
      document.body.append(input);
      input.select();
      document.execCommand("copy");
      input.remove();
    }
    setCopied(true);
  }

  return (
    <>
      <Button tone={tone} onClick={start} className={className}>
        {label}
      </Button>
      {open &&
        createPortal(
          <dialog
            ref={(el) => {
              if (el && !el.open) el.showModal();
            }}
            onClose={() => setOpen(false)}
            onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
            className="rise m-auto w-[min(92vw,460px)] rounded-card bg-sheet p-0 text-ink"
            aria-labelledby="share-title"
          >
            <div className="p-7">
              <div className="flex items-start justify-between gap-4">
                <h2 id="share-title" className="display text-[32px]">
                  Know someone job hunting?
                </h2>
                <form method="dialog">
                  <button className="-mr-2 -mt-1 grid size-9 place-items-center rounded-full text-[20px] hover:bg-paper" aria-label="Close">
                    ×
                  </button>
                </form>
              </div>
              <p className="mt-3 text-[15px] text-muted">Send them Joblessly. It&rsquo;s free to start.</p>

              <div className="mt-6 overflow-hidden rounded-[18px] border border-line">
                <div className="flex aspect-[1200/630] flex-col justify-between bg-canvas p-5">
                  <Wordmark className="text-[16px]" />
                  <span className="display text-[30px]">AI took your first job?</span>
                </div>
                <p className="truncate px-4 py-2.5 text-[13px] text-muted">{url.replace(/^https?:\/\//, "")}</p>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {targets.map((t) => (
                  <a key={t.name} href={t.href} target="_blank" rel="noreferrer" className="flex h-11 items-center justify-center rounded-full border border-line text-[13px] font-semibold transition-colors hover:border-ink">
                    {t.name}
                  </a>
                ))}
              </div>
              <button
                className={cx("mt-3 flex h-12 w-full items-center justify-between rounded-full border px-5 text-[14px] font-semibold transition-colors", copied ? "border-brand bg-brand text-on-brand" : "border-line hover:border-ink")}
                onClick={copy}
              >
                <span className="truncate">{url.replace(/^https?:\/\//, "")}</span>
                <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
              </button>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
