/* Shared by the boards: a card that changes place glides there from where it was last seen. */

export type Point = { x: number; y: number };

export const cardsIn = (root: HTMLElement | null) => [...(root?.querySelectorAll<HTMLElement>("[data-card]") ?? [])];

// Layout offsets ignore transforms, so a card that is mid-glide still reports its resting place.
export const where = (el: HTMLElement): Point => ({ x: el.offsetLeft, y: el.offsetTop });

export function saveSpots(root: HTMLElement | null, spots: Map<string, Point>) {
  spots.clear();
  // A card in a hidden column has no place to glide from.
  for (const el of cardsIn(root)) if (el.offsetParent) spots.set(el.dataset.card!, where(el));
}

export function glide(el: HTMLElement, from: Point) {
  const to = where(el);
  const [dx, dy] = [from.x - to.x, from.y - to.y];
  if ((!dx && !dy) || !el.offsetParent || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const lifted = { position: "relative", zIndex: 5 };
  el.animate([{ ...lifted, transform: `translate(${dx}px, ${dy}px)` }, { ...lifted, transform: "none" }], { duration: Math.min(520, 200 + Math.hypot(dx, dy)), easing: "cubic-bezier(0.25, 0.8, 0.25, 1)" });
}

/** Which of these columns is under the pointer, or -1. */
export const columnAt = (columns: Iterable<Element>, x: number, y: number) =>
  [...columns].findIndex((c) => {
    const r = c.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
