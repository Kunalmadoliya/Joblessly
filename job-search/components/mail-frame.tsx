"use client";

import { useEffect, useRef, useState } from "react";
import MailBody from "./mail-body";

const ALWAYS = "mail-images";
const always = () => {
  try {
    return localStorage.getItem(ALWAYS) === "1";
  } catch {
    return false;
  }
};

// Emails are drawn for a white page around 600px wide.
const BASE = `
html{height:auto!important;overflow:hidden;color-scheme:light;background:#fff}
body{height:auto!important;min-height:0!important;margin:16px;display:flow-root;color:#1c1f26;font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;overflow-wrap:break-word}
img:not([width]):not([style*="width"]){max-width:100%;height:auto}
.fit :is(table[width],table[style*="width"]){width:100%!important}
.fit :is(table,tr,td,th,div,p,img){min-width:0!important;max-width:100%!important}
.fit :is(td,th){width:auto!important}
.fit img{height:auto!important}
img[data-src]{max-height:120px!important;border-radius:6px;background:#e9ecf0}
img[data-src]:not([height]){height:40px!important}`;

/** Stands in for a hidden picture, so the browser draws a quiet box and not a broken one. */
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** No scripts, no forms, no fonts, and no remote pictures until the reader asks for them. */
function page(html: string, images: boolean) {
  const csp = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${images ? " https:" : ""}; form-action 'none'; base-uri 'none'`;
  const body = images ? html.replaceAll(' data-src="', ' src="') : html.replaceAll(' data-src="', ` src="${BLANK}" data-src="`);
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width"><style>${BASE}</style>${body.replaceAll("<a ", '<a target="_blank" ')}`;
}

function Frame({ html, images }: { html: string; images: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const frame = ref.current;
    if (!frame) return;
    let seen: Document | null = null;
    let watch: ResizeObserver | undefined;
    let next = 0;

    const fit = () => {
      const root = seen?.documentElement;
      const body = seen?.body;
      if (!root || !body || !root.clientWidth) return;
      root.classList.remove("fit");
      body.style.zoom = "1";
      // A little too wide shrinks. Much too wide lets the columns narrow first, so the words stay readable.
      if (root.scrollWidth > root.clientWidth * 1.15) root.classList.add("fit");
      if (root.scrollWidth > root.clientWidth + 1) body.style.zoom = String(Math.max(0.35, root.clientWidth / root.scrollWidth));
      frame.style.height = `${Math.ceil(root.getBoundingClientRect().height)}px`;
    };
    const start = () => {
      const doc = frame.contentDocument;
      if (!doc?.body || doc.URL !== "about:srcdoc" || doc === seen) return;
      seen = doc;
      watch = new ResizeObserver(() => {
        cancelAnimationFrame(next);
        next = requestAnimationFrame(fit);
      });
      watch.observe(doc.body);
      fit();
    };
    // "load" waits for every picture, so look for the words before that.
    const look = () => {
      if (frame.contentDocument?.readyState !== "loading") start();
      if (!seen) next = requestAnimationFrame(look);
    };
    look();
    const loaded = () => {
      start();
      fit();
    };
    frame.addEventListener("load", loaded);
    return () => {
      frame.removeEventListener("load", loaded);
      cancelAnimationFrame(next);
      watch?.disconnect();
    };
  }, []);

  return (
    <iframe
      ref={ref}
      title="Email"
      // Same origin only so the page can measure it. Without allow-scripts nothing inside can run.
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      srcDoc={page(html, images)}
      className="block h-40 w-full border-0"
      style={{ colorScheme: "light" }}
    />
  );
}

const quiet = "font-medium text-ink underline-offset-4 hover:underline";

/** An email with a design of its own, shown the way its sender drew it. */
export default function MailFrame({ html, text }: { html: string; text: string }) {
  const [images, setImages] = useState(always);
  const [plain, setPlain] = useState(false);
  const hidden = !images && !plain && html.includes(' data-src="');

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] leading-6 text-muted">
        {hidden && (
          <>
            <button className={quiet} title="Hidden for now, because loading them tells the sender that you opened this email" onClick={() => setImages(true)}>Show images</button>
            <button
              className={quiet}
              onClick={() => {
                setImages(true);
                try {
                  localStorage.setItem(ALWAYS, "1");
                } catch {}
              }}
            >
              Always show
            </button>
          </>
        )}
        {text && <button className={`${quiet} ml-auto`} onClick={() => setPlain(!plain)}>{plain ? "Show design" : "Text only"}</button>}
      </div>
      {plain ? (
        <MailBody text={text} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-line bg-white">
          <Frame key={String(images)} html={html} images={images} />
        </div>
      )}
    </>
  );
}
