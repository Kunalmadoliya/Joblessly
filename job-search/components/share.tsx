"use client";

import Image from "next/image";
import { useState } from "react";
import { createPortal } from "react-dom";
import { INVITE_IMAGE } from "@/lib/page-meta";
import { SITE } from "@/lib/site";
import { Button } from "./ui";

export function ShareButton({ label = "Share Joblessly", tone = "outline", className }: { label?: string; tone?: "outline" | "inverse" | "ghost" | "solid"; className?: string }) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const url = `${SITE.url}${SITE.invitePath}`;
  const text = SITE.shareText;
  const enc = encodeURIComponent;
  const targets = [
    { name: "WhatsApp", href: `https://wa.me/?text=${enc(`${text} ${url}`)}` },
    { name: "LinkedIn", href: `https://www.linkedin.com/sharing/share-offsite/?url=${enc(url)}` },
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
            className="rise m-auto w-[min(92vw,420px)] rounded-card bg-sheet p-0 text-ink"
            aria-labelledby="share-title"
          >
            <div className="p-6 max-sm:p-5">
              <div className="flex items-start justify-between gap-4">
                <h2 id="share-title" className="text-[21px] font-semibold leading-snug tracking-[-0.02em]">
                  Know someone job hunting?
                </h2>
                <form method="dialog">
                  <button className="-mr-2 -mt-1 grid size-9 place-items-center rounded-full text-[20px] hover:bg-paper" aria-label="Close">
                    ×
                  </button>
                </form>
              </div>
              <p className="mt-1.5 text-[14px] text-muted">Send them Joblessly. It&rsquo;s free to start.</p>

              <Image src={INVITE_IMAGE.url} alt={INVITE_IMAGE.alt} width={INVITE_IMAGE.width} height={INVITE_IMAGE.height} sizes="380px" className="mt-5 h-auto w-full rounded-xl border border-line" />

              <div className="mt-4 grid grid-cols-2 gap-2">
                {targets.map((t) => (
                  <a key={t.name} href={t.href} target="_blank" rel="noreferrer" className="chip flex h-11 items-center justify-center rounded-[10px] text-[14px] font-medium">
                    {t.name}
                  </a>
                ))}
              </div>
              <Button className="mt-2.5 h-11 w-full" onClick={copy}>
                <span aria-live="polite">{copied ? "Copied" : "Copy invite link"}</span>
              </Button>
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
