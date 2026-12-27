"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore, type RefObject } from "react";

const REDUCE = "(prefers-reduced-motion: reduce)";
const subscribeReduce = (cb: () => void) => {
  const m = matchMedia(REDUCE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const IDLE = 8000;

/** Plays while on screen. `take` hands it to the visitor, and it starts over once they have left it alone. */
export function useAutoplay(ref: RefObject<HTMLElement | null>, threshold: number, onRestart: () => void) {
  const [visible, setVisible] = useState(false);
  const [mine, setMine] = useState(false);
  const still = useSyncExternalStore(subscribeReduce, () => matchMedia(REDUCE).matches, () => true);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const restart = useEffectEvent(onRestart);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold });
    if (ref.current) io.observe(ref.current);
    return () => {
      io.disconnect();
      clearTimeout(idle.current);
    };
  }, [ref, threshold]);

  useEffect(() => {
    if (!mine) return;
    const wait = () => {
      idle.current = setTimeout(() => {
        // Never wipe out something they are still typing.
        if (ref.current?.contains(document.activeElement) && document.activeElement?.matches("input, textarea")) return wait();
        restart();
        setMine(false);
      }, IDLE);
    };
    const again = () => {
      clearTimeout(idle.current);
      wait();
    };
    const el = ref.current;
    wait();
    el?.addEventListener("pointerdown", again);
    el?.addEventListener("keydown", again);
    return () => {
      clearTimeout(idle.current);
      el?.removeEventListener("pointerdown", again);
      el?.removeEventListener("keydown", again);
    };
  }, [mine, ref]);

  return { running: visible && !mine && !still, still, mine, take: () => setMine(true) };
}
