"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Runs the CSS loops inside it only while they are on screen. */
export function Play({ className, children }: { className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => el.toggleAttribute("data-on", e.isIntersecting), { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} aria-hidden className={`ld-play ${className ?? ""}`}>
      {children}
    </div>
  );
}
